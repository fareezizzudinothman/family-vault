import type { Logger } from 'pino';
import type { RemindersService } from '../modules/reminders/reminders.service.js';

const INTERVAL_MS = 60 * 60_000;

/** Hourly, because the service itself knows who should get an email now. */
export function startReminderJob(reminders: RemindersService, logger: Logger): () => void {
  const run = () => {
    reminders.sendEmails().then(
      (sent) => {
        if (sent) logger.info({ sent }, 'Reminder emails sent');
      },
      (error: Error) => logger.error({ reason: error.message }, 'Reminder emails failed'),
    );
  };
  const timer = setInterval(run, INTERVAL_MS);
  timer.unref();
  return () => clearInterval(timer);
}
