export interface DatabaseConfig {
  host: string;
  port: number;
  database: string;
  schema: string;
  user: string;
  password: string;
  ssl: boolean;
  poolMax: number;
  connectTimeoutMs: number;
  idleTimeoutMs: number;
  queryTimeoutMs: number;
}

export type DatabaseHealth =
  { status: 'up'; latencyMs: number } | { status: 'down'; reason: string };
