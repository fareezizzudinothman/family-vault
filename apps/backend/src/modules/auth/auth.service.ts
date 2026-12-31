import { randomBytes } from 'node:crypto';
import type pg from 'pg';
import type { Logger } from 'pino';
import { withTransaction } from '../../../../../databases/connection/database.pool.js';
import type { AuthConfig } from '../../config/app.config.js';
import type { Mailer } from '../../services/mail/mailer.js';
import { AppError } from '../../utils/app-error.js';
import { createToken, decrypt, encrypt, sha256 } from '../../utils/crypto.js';
import { recordAudit } from '../audit/audit.repository.js';
import * as repository from './auth.repository.js';
import { toPublicUser } from './auth.repository.js';
import type {
  AuthContext,
  ClientInfo,
  NewSession,
  PublicUser,
  SessionInfo,
  SessionStage,
  UserRecord,
} from './auth.types.js';
import { beginAttempt } from './login-throttle.js';
import { assertAcceptablePassword, hashPassword, needsRehash, verifyPassword } from './password.js';
import { createTotpSecret, matchTotp, toBase32, totpUri } from './totp.js';

const MFA_PENDING_MS = 5 * 60_000;
const RESET_MINUTES = 30;
const RESETS_PER_HOUR = 3;
const RECOVERY_CODE_COUNT = 10;

export type LoginResult =
  | { session: NewSession; mfaRequired: true }
  | { session: NewSession; mfaRequired: false; user: PublicUser };

const normalizeRecoveryCode = (code: string) => code.toUpperCase().replace(/[^A-Z2-7]/g, '');

export const usernameInUse = () => {
  const message = 'This username is already taken. Choose another one.';
  return new AppError(409, 'USERNAME_IN_USE', message, { username: message });
};

export class AuthService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly config: AuthConfig,
    private readonly mailer: Mailer,
    private readonly logger: Logger,
  ) {}

  /** `login` is a username or an email address. */
  async login(login: string, password: string, client: ClientInfo): Promise<LoginResult> {
    const user = await repository.findUserByLogin(this.pool, login);
    // Counted per account, so switching between username and email gives no extra guesses.
    const finish = await beginAttempt(this.pool, user?.email ?? login, client.ip);
    const matches = await verifyPassword(user?.passwordHash, password);
    // One message for every cause, so it does not reveal which accounts exist.
    if (!user || !matches || !user.isActive) {
      if (user) await this.auditFailedLogin(user, client);
      throw new AppError(401, 'INVALID_LOGIN', 'The username, email or password is not correct.');
    }

    if (needsRehash(user.passwordHash)) {
      const upgraded = await hashPassword(password);
      await repository.upgradePasswordHash(this.pool, user.id, user.passwordHash, upgraded);
    }

    if (user.mfaEnabled) {
      await finish('password_ok');
      const session = await this.startSession(this.pool, user.id, 'mfa_pending', client);
      return { session, mfaRequired: true };
    }
    const session = await this.startSession(this.pool, user.id, 'active', client);
    await this.audit(this.pool, user, 'auth.login', client);
    await finish('success');
    return { session, mfaRequired: false, user: toPublicUser(user) };
  }

  /** Second login step. `code` is from an authenticator app or a one-time recovery code. */
  async completeMfa(
    pendingToken: string | undefined,
    code: string,
    client: ClientInfo,
  ): Promise<{ session: NewSession; user: PublicUser }> {
    const expired = new AppError(401, 'LOGIN_EXPIRED', 'Please log in again.');
    if (!pendingToken) throw expired;
    const pendingHash = sha256(pendingToken);
    const user = await repository.findPendingUser(this.pool, pendingHash);
    if (!user) throw expired;

    const finish = await beginAttempt(this.pool, user.email, client.ip);
    const accepted =
      (await this.useTotp(this.pool, user.id, code, true)) ||
      (await repository.consumeRecoveryCode(
        this.pool,
        user.id,
        sha256(normalizeRecoveryCode(code)),
      ));
    if (!accepted) {
      await this.auditFailedLogin(user, client, { step: 'code' });
      throw new AppError(401, 'INVALID_CODE', 'That code is not correct.');
    }

    // A new token replaces the pending one, which never becomes a full session.
    const session = await withTransaction(this.pool, async (db) => {
      if (!(await repository.deleteSessionByToken(db, pendingHash))) throw expired;
      await this.audit(db, user, 'auth.login', client, { twoStep: true });
      return this.startSession(db, user.id, 'active', client);
    });
    await finish('success');
    return { session, user: toPublicUser(user) };
  }

  async authenticate(token: string): Promise<AuthContext | undefined> {
    return repository.useSession(this.pool, sha256(token), this.config.sessionIdleMs);
  }

  async logout(token: string, auth: AuthContext | undefined, client: ClientInfo): Promise<void> {
    await repository.deleteSessionByToken(this.pool, sha256(token));
    if (auth) await this.audit(this.pool, auth.user, 'auth.logout', client);
  }

  listSessions(auth: AuthContext): Promise<SessionInfo[]> {
    return repository.listSessions(
      this.pool,
      auth.user.id,
      auth.sessionId,
      this.config.sessionIdleMs,
    );
  }

  async endSession(auth: AuthContext, id: string): Promise<void> {
    if (!(await repository.deleteSession(this.pool, auth.user.id, id))) {
      throw new AppError(404, 'NOT_FOUND', 'This device is already logged out.');
    }
  }

  /** Never reports whether the account exists. */
  async requestPasswordReset(login: string): Promise<void> {
    const user = await repository.findUserByLogin(this.pool, login);
    if (!user?.isActive) return;
    if (!this.mailer.enabled) {
      this.logger.warn({ userId: user.id }, 'Password reset requested, but email is not set up');
      return;
    }
    if ((await repository.countRecentResets(this.pool, user.id)) >= RESETS_PER_HOUR) return;

    const { token, hash } = createToken();
    await withTransaction(this.pool, async (db) => {
      await repository.invalidateResetTokens(db, user.id);
      await repository.insertResetToken(db, user.id, hash, RESET_MINUTES);
    });
    await this.mailer.send({
      to: user.email,
      subject: 'Reset your Family Vault password',
      // The token follows "#", so browsers never send it to a server or proxy log.
      text: [
        `Hello ${user.displayName},`,
        `Open this link within ${RESET_MINUTES} minutes to choose a new password:`,
        `${this.config.appUrl}/#/reset?token=${token}`,
        'If you did not ask for this, ignore this message. Your password stays the same.',
      ].join('\n\n'),
    });
  }

  async resetPassword(token: string, password: string, client: ClientInfo): Promise<void> {
    const invalid = new AppError(
      400,
      'INVALID_RESET_LINK',
      'This link has expired or was already used. Please request a new one.',
    );
    const tokenHash = sha256(token);
    const user = await repository.findUserByResetToken(this.pool, tokenHash);
    if (!user) throw invalid;
    // Checked before the token is used up, so a weak password can be corrected.
    assertAcceptablePassword(password, user, 'password', this.config.passwordMin);

    const passwordHash = await hashPassword(password);
    await withTransaction(this.pool, async (db) => {
      if (!(await repository.consumeResetToken(db, tokenHash))) throw invalid;
      await repository.setPasswordHash(db, user.id, passwordHash);
      await repository.deleteUserSessions(db, user.id);
      await this.audit(db, user, 'auth.password_reset', client);
    });
    this.notifyPasswordChanged(user);
  }

  async changeUsername(auth: AuthContext, username: string, client: ClientInfo): Promise<void> {
    await withTransaction(this.pool, async (db) => {
      if (!(await repository.setUsername(db, auth.user.id, username))) throw usernameInUse();
      await this.audit(db, auth.user, 'auth.username_changed', client);
    });
  }

  async changePassword(
    auth: AuthContext,
    current: string,
    next: string,
    client: ClientInfo,
  ): Promise<void> {
    const user = await this.confirmPassword(auth, current, client, 'currentPassword');
    assertAcceptablePassword(next, user, 'newPassword', this.config.passwordMin);
    const passwordHash = await hashPassword(next);
    await withTransaction(this.pool, async (db) => {
      await repository.setPasswordHash(db, user.id, passwordHash);
      await repository.invalidateResetTokens(db, user.id);
      await repository.deleteUserSessions(db, user.id, auth.sessionId);
      await this.audit(db, user, 'auth.password_changed', client);
    });
    this.notifyPasswordChanged(user);
  }

  async beginMfaSetup(
    auth: AuthContext,
    password: string,
    client: ClientInfo,
  ): Promise<{ secret: string; uri: string }> {
    await this.confirmPassword(auth, password, client, 'password');
    const secret = createTotpSecret();
    const encrypted = encrypt(this.config.encryptionKey, secret, auth.user.id);
    if (!(await repository.saveUnconfirmedTotp(this.pool, auth.user.id, encrypted))) {
      throw new AppError(409, 'MFA_ALREADY_ON', 'Two-step login is already on.');
    }
    return { secret: toBase32(secret), uri: totpUri(secret, auth.user.email) };
  }

  /** Turns two-step login on once a code proves the app is set up. Returns recovery codes. */
  async confirmMfaSetup(auth: AuthContext, code: string, client: ClientInfo): Promise<string[]> {
    const finish = await beginAttempt(this.pool, auth.user.email, client.ip);
    const codes = Array.from({ length: RECOVERY_CODE_COUNT }, () => toBase32(randomBytes(10)));
    // One transaction: two-step login never turns on without its recovery codes.
    await withTransaction(this.pool, async (db) => {
      if (!(await this.useTotp(db, auth.user.id, code, false))) {
        const message = 'That code is not correct. Check the time on your phone and try again.';
        throw new AppError(400, 'INVALID_CODE', message, { code: message });
      }
      await repository.replaceRecoveryCodes(db, auth.user.id, codes.map(sha256));
      await repository.deleteUserSessions(db, auth.user.id, auth.sessionId);
      await this.audit(db, auth.user, 'auth.two_step_on', client);
    });
    await finish('success');
    return codes.map((value) => value.match(/.{4}/g)!.join('-'));
  }

  async disableMfa(auth: AuthContext, password: string, client: ClientInfo): Promise<void> {
    await this.confirmPassword(auth, password, client, 'password');
    await withTransaction(this.pool, async (db) => {
      await repository.deleteMfa(db, auth.user.id);
      await this.audit(db, auth.user, 'auth.two_step_off', client);
    });
  }

  /** Asks for the password again, so an unlocked device is not enough for sensitive changes. */
  private async confirmPassword(
    auth: AuthContext,
    password: string,
    client: ClientInfo,
    field: string,
  ): Promise<UserRecord> {
    const finish = await beginAttempt(this.pool, auth.user.email, client.ip);
    const user = await repository.findUserById(this.pool, auth.user.id);
    if (!user || !(await verifyPassword(user.passwordHash, password))) {
      const message = 'The password is not correct.';
      throw new AppError(400, 'WRONG_PASSWORD', message, { [field]: message });
    }
    await finish('success');
    return user;
  }

  private async useTotp(
    db: pg.Pool | pg.PoolClient,
    userId: string,
    code: string,
    confirmed: boolean,
  ): Promise<boolean> {
    const encrypted = await repository.findTotpSecret(db, userId, confirmed);
    if (!encrypted) return false;
    const secret = decrypt(this.config.encryptionKey, encrypted, userId);
    const step = matchTotp(secret, code);
    return step !== undefined && repository.claimTotpStep(db, userId, step);
  }

  private async startSession(
    db: pg.Pool | pg.PoolClient,
    userId: string,
    stage: SessionStage,
    client: ClientInfo,
  ): Promise<NewSession> {
    const { token, hash } = createToken();
    const maxAgeMs = stage === 'active' ? this.config.sessionMaxMs : MFA_PENDING_MS;
    await repository.insertSession(
      db,
      { userId, tokenHash: hash, stage, lifetimeMs: maxAgeMs },
      client,
    );
    return { token, maxAgeMs };
  }

  /** The account is the target, not the actor: someone else may have been trying. */
  private auditFailedLogin(
    user: UserRecord,
    client: ClientInfo,
    details: Record<string, unknown> = {},
  ): Promise<void> {
    return recordAudit(this.pool, {
      familyId: user.familyId,
      actorId: null,
      action: 'auth.login_failed',
      target: { type: 'user', id: user.id },
      details,
      ip: client.ip,
    });
  }

  private audit(
    db: pg.Pool | pg.PoolClient,
    user: { id: string; familyId: string },
    action: string,
    client: ClientInfo,
    details?: Record<string, unknown>,
  ): Promise<void> {
    return recordAudit(db, {
      familyId: user.familyId,
      actorId: user.id,
      action,
      ...(details && { details }),
      ip: client.ip,
    });
  }

  /** The password is already changed, so a mail failure is only logged. */
  private notifyPasswordChanged(user: UserRecord): void {
    this.mailer
      .send({
        to: user.email,
        subject: 'Your Family Vault password was changed',
        text: `Hello ${user.displayName},\n\nYour password was just changed. If this was not you, reset it now at ${this.config.appUrl}/#/forgot`,
      })
      .catch((error: Error) => {
        this.logger.error({ reason: error.message }, 'Password change notice was not sent');
      });
  }
}
