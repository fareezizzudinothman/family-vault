export interface UserRecord {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  isActive: boolean;
  mfaEnabled: boolean;
}

/** What the browser may know about the signed-in user. */
export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  mfaEnabled: boolean;
}

export interface AuthContext {
  sessionId: string;
  user: PublicUser;
}

export interface ClientInfo {
  ip: string;
  userAgent: string | undefined;
}

export interface NewSession {
  token: string;
  maxAgeMs: number;
}

export type SessionStage = 'mfa_pending' | 'active';
export type AttemptOutcome = 'failed' | 'password_ok' | 'success' | 'blocked';
