import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { loadDatabaseConfig } from '../../../../databases/connection/database.config.js';
import { createDatabasePool } from '../../../../databases/connection/database.pool.js';
import { findMissingPatches } from '../../../../databases/connection/required-patches.js';
import { createAccount, recoverAccount } from '../modules/auth/account-admin.js';
import { anyUserExists } from '../modules/users/users.repository.js';
import { AppError } from '../utils/app-error.js';

const USAGE = `Usage:
  npm run user:create                     first account of this installation
  npm run user:create -- --new-family     another, completely separate family
  npm run user:recover                    set a new password
  npm run user:recover -- --disable-mfa   also turn two-step login off
`;

let hidden = false;
const output = new Writable({
  write(chunk: Buffer, _encoding, done) {
    if (!hidden) process.stdout.write(chunk);
    done();
  },
});
const prompt = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY });
// Reading lines through one iterator also works when input is piped in.
const lines = prompt[Symbol.asyncIterator]();

async function ask(question: string, secret = false): Promise<string> {
  process.stdout.write(question);
  hidden = secret;
  const line = await lines.next();
  if (secret) process.stdout.write('\n');
  hidden = false;
  return line.done ? '' : line.value;
}

async function askNewPassword(): Promise<string> {
  const password = await ask('New password (hidden, at least 12 characters): ', true);
  if ((await ask('Repeat the password: ', true)) !== password) {
    throw new AppError(400, 'MISMATCH', 'The passwords do not match.');
  }
  return password;
}

async function main(): Promise<void> {
  const [command, option] = process.argv.slice(2);
  const allowedOption = command === 'create' ? '--new-family' : '--disable-mfa';
  if (!['create', 'recover'].includes(command ?? '') || (option && option !== allowedOption)) {
    throw new AppError(400, 'USAGE', USAGE);
  }

  const pool = createDatabasePool(loadDatabaseConfig(process.env), () => undefined);
  try {
    const missing = await findMissingPatches(pool);
    if (missing.length > 0) {
      const names = missing.join(', ');
      throw new AppError(409, 'PATCHES', `Apply these database patches first: ${names}`);
    }
    if (command === 'create' && !option && (await anyUserExists(pool))) {
      const message = 'An account already exists. Log in and invite people from the Accounts page.';
      throw new AppError(409, 'EXISTS', message);
    }
    if (command === 'create') {
      const email = await ask('Email: ');
      const username = await ask('Username, to log in with: ');
      const displayName = await ask('Name: ');
      const familyName = await ask('Family name: ');
      const password = await askNewPassword();
      await createAccount(pool, { email, username, displayName, familyName, password });
      process.stdout.write('Account created. You can log in now.\n');
    } else {
      const login = await ask('Username or email: ');
      const disableMfa = option === '--disable-mfa';
      await recoverAccount(pool, { login, password: await askNewPassword(), disableMfa });
      process.stdout.write('Password changed. The account was logged out everywhere.\n');
    }
  } finally {
    await pool.end();
  }
}

try {
  await main();
} catch (error) {
  const { message, fields } = error as AppError;
  process.stderr.write(`${fields ? Object.values(fields).join('\n') : message || String(error)}\n`);
  process.exitCode = 1;
} finally {
  prompt.close();
}
