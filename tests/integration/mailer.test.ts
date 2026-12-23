import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { createMailer } from '../../backend/src/services/mail/mailer.js';

const message = { to: 'a@example.com', subject: 'Hello', text: 'Body text' };

it('outbox writes a private file', async () => {
  const parent = await mkdtemp(path.join(tmpdir(), 'family-vault-mail-'));
  const directory = path.join(parent, 'outbox');
  await createMailer({ driver: 'outbox', directory }).send(message);
  const [file] = await readdir(directory);
  const target = path.join(directory, file!);
  expect(await readFile(target, 'utf8')).toContain('Body text');
  expect((await stat(target)).mode & 0o777).toBe(0o600);
  await rm(parent, { recursive: true });
});

it('none sends nothing and says so', async () => {
  const mailer = createMailer({ driver: 'none' });
  expect(mailer.enabled).toBe(false);
  await mailer.send(message);
});

it('smtp delivers to a mail server', async () => {
  let received = '';
  const server = createServer((socket) => {
    let inData = false;
    socket.write('220 test\r\n');
    socket.on('data', (chunk) => {
      const text = chunk.toString();
      received += text;
      if (inData) {
        if (!received.endsWith('\r\n.\r\n')) return;
        inData = false;
        socket.write('250 ok\r\n');
      } else if (text.startsWith('DATA')) {
        inData = true;
        socket.write('354 go\r\n');
      } else if (text.startsWith('QUIT')) socket.end('221 bye\r\n');
      else socket.write('250 ok\r\n');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const mailer = createMailer({
    driver: 'smtp',
    from: 'vault@example.com',
    host: '127.0.0.1',
    port: (server.address() as AddressInfo).port,
    secure: false,
    user: undefined,
    password: undefined,
  });
  await mailer.send(message);
  server.close();
  expect(received).toContain('MAIL FROM:<vault@example.com>');
  expect(received).toContain('RCPT TO:<a@example.com>');
  expect(received).toContain('Body text');
});
