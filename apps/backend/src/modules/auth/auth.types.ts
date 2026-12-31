import type { Permission, PermissionOverrides, Role } from '../users/permissions.js';

export interface UserRecord {
  id: string;
  email: string;
  /** Null until the person chooses one. */
  username: string | null;
  displayName: string;
  passwordHash: string;
  familyId: string;
  familyName: string;
  role: Role;
  overrides: PermissionOverrides;
  isActive: boolean;
  mfaEnabled: boolean;
}

/** What the browser may know about the signed-in user. */
export interface PublicUser {
  id: string;
  email: string;
  /** Null until the person chooses one. */
  username: string | null;
  displayName: string;
  mfaEnabled: boolean;
  familyId: string;
  familyName: string;
  role: Role;
  permissions: Permission[];
}

export interface SessionInfo {
  id: string;
  device: string | null;
  ip: string | null;
  createdAt: Date;
  lastSeenAt: Date;
  current: boolean;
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
