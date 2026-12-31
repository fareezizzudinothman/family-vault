import type pg from 'pg';
import type { Logger } from 'pino';
import { withTransaction } from '../../../../../databases/connection/database.pool.js';
import type { AuthConfig } from '../../config/app.config.js';
import type { Mailer } from '../../services/mail/mailer.js';
import { AppError } from '../../utils/app-error.js';
import { createToken, sha256 } from '../../utils/crypto.js';
import { recordAudit } from '../audit/audit.repository.js';
import { findUserByEmail, insertUser } from '../auth/auth.repository.js';
import { usernameInUse } from '../auth/auth.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { assertAcceptablePassword, hashPassword } from '../auth/password.js';
import { canManageRole, type Role } from '../users/permissions.js';
import { lockFamily } from '../users/users.repository.js';
import * as repository from './invitations.repository.js';

const VALID_DAYS = 7;

export class InvitationsService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly config: Pick<AuthConfig, 'appUrl' | 'passwordMin'>,
    private readonly mailer: Mailer,
    private readonly logger: Logger,
  ) {}

  list(auth: AuthContext): Promise<repository.Invitation[]> {
    return repository.listInvitations(this.pool, auth.user.familyId);
  }

  /** Returns the link too, so it can be shared another way. It is not retrievable later. */
  async create(
    auth: AuthContext,
    input: { email: string; role: Role },
    ip: string,
  ): Promise<{ link: string; emailed: boolean }> {
    if (!canManageRole(auth.user.role, input.role)) {
      throw new AppError(403, 'ROLE_TOO_HIGH', 'You cannot give someone this role.');
    }
    if (await findUserByEmail(this.pool, input.email)) {
      const message = 'This email already has an account.';
      throw new AppError(409, 'EMAIL_IN_USE', message, { email: message });
    }

    const { token, hash } = createToken();
    const { familyId, id: invitedBy } = auth.user;
    await withTransaction(this.pool, async (db) => {
      await lockFamily(db, familyId);
      // Inviting someone again replaces the earlier link.
      await repository.revokeInvitation(db, familyId, { email: input.email });
      const id = await repository.insertInvitation(db, {
        ...input,
        familyId,
        tokenHash: hash,
        invitedBy,
        days: VALID_DAYS,
      });
      await recordAudit(db, {
        familyId,
        actorId: invitedBy,
        action: 'invitations.created',
        target: { type: 'invitation', id },
        details: input,
        ip,
      });
    });

    const link = `${this.config.appUrl}/#/invite?token=${token}`;
    return { link, emailed: await this.email(auth, input.email, link) };
  }

  async revoke(auth: AuthContext, id: string, ip: string): Promise<void> {
    await withTransaction(this.pool, async (db) => {
      const revoked = await repository.revokeInvitation(db, auth.user.familyId, { id });
      if (!revoked) throw new AppError(404, 'NOT_FOUND', 'This invitation was not found.');
      await recordAudit(db, {
        familyId: auth.user.familyId,
        actorId: auth.user.id,
        action: 'invitations.revoked',
        target: { type: 'invitation', id },
        details: { email: revoked.email },
        ip,
      });
    });
  }

  async lookup(token: string): Promise<{ email: string; familyName: string }> {
    const { email, familyName } = await this.findOpen(token);
    return { email, familyName };
  }

  async accept(
    input: { token: string; username: string; displayName: string; password: string },
    ip: string,
  ): Promise<void> {
    const invitation = await this.findOpen(input.token);
    const { email } = invitation;
    const { username } = input;
    assertAcceptablePassword(
      input.password,
      { email, username },
      'password',
      this.config.passwordMin,
    );
    const passwordHash = await hashPassword(input.password);
    await withTransaction(this.pool, async (db) => {
      if (!(await repository.markAccepted(db, invitation.id))) throw invalidLink();
      const userId = await insertUser(db, {
        email,
        username,
        displayName: input.displayName,
        passwordHash,
        familyId: invitation.familyId,
        role: invitation.role,
      });
      if (!userId) {
        // Nothing is saved, so the link still works with another username.
        if (!(await findUserByEmail(this.pool, email))) throw usernameInUse();
        throw new AppError(409, 'EMAIL_IN_USE', 'This email already has an account.');
      }
      await recordAudit(db, {
        familyId: invitation.familyId,
        actorId: userId,
        action: 'invitations.accepted',
        target: { type: 'invitation', id: invitation.id },
        details: { role: invitation.role },
        ip,
      });
    });
  }

  private async findOpen(token: string): Promise<repository.OpenInvitation> {
    const invitation = await repository.findOpenInvitation(this.pool, sha256(token));
    // The inviter may have lost the right to give this role since sending the link.
    if (!invitation || !canManageRole(invitation.inviterRole, invitation.role)) throw invalidLink();
    return invitation;
  }

  private async email(auth: AuthContext, to: string, link: string): Promise<boolean> {
    if (!this.mailer.enabled) return false;
    try {
      await this.mailer.send({
        to,
        subject: `${auth.user.displayName} invited you to Family Vault`,
        text: `Hello,\n\n${auth.user.displayName} invited you to join "${auth.user.familyName}" on Family Vault. Open this link within ${VALID_DAYS} days to create your account:\n\n${link}\n\nIf you do not know this person, ignore this message.`,
      });
      return true;
    } catch (error) {
      this.logger.error({ reason: (error as Error).message }, 'Invitation email failed');
      return false;
    }
  }
}

const invalidLink = () =>
  new AppError(
    400,
    'INVALID_INVITATION',
    'This invitation has expired or was already used. Please ask for a new one.',
  );
