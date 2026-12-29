import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createTransport } from 'nodemailer';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface Mailer {
  /** False when no mail can be sent, so callers can log that instead of failing. */
  readonly enabled: boolean;
  send(message: MailMessage): Promise<void>;
}

export type MailConfig =
  | { driver: 'none' }
  | { driver: 'outbox'; directory: string }
  | {
      driver: 'smtp';
      from: string;
      host: string;
      port: number;
      secure: boolean;
      user: string | undefined;
      password: string | undefined;
    };

export function createMailer(config: MailConfig): Mailer {
  switch (config.driver) {
    case 'none':
      return { enabled: false, send: () => Promise.resolve() };

    // Development only: writes messages to a private folder instead of sending them.
    case 'outbox':
      return {
        enabled: true,
        send: async ({ to, subject, text }) => {
          await mkdir(config.directory, { recursive: true, mode: 0o700 });
          const file = path.join(config.directory, `${Date.now()}-${randomUUID()}.txt`);
          await writeFile(file, `To: ${to}\nSubject: ${subject}\n\n${text}\n`, { mode: 0o600 });
        },
      };

    case 'smtp': {
      const isLocal = ['localhost', '127.0.0.1', '::1'].includes(config.host);
      const transport = createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        // Reset links must not cross the network unencrypted.
        requireTLS: !config.secure && !isLocal,
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
        ...(config.user && { auth: { user: config.user, pass: config.password ?? '' } }),
      });
      return {
        enabled: true,
        send: async (message) => {
          await transport.sendMail({ from: config.from, ...message });
        },
      };
    }
  }
}
