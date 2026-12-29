import { Router } from 'express';
import { getAuth } from '../../middleware/authentication.js';
import { validate } from '../../utils/validate.js';
import { hideSchema, reminderSettingsSchema } from './reminders.schemas.js';
import type { RemindersService } from './reminders.service.js';

/** Everyone has their own reminders, about what they may see. */
export function remindersRoutes(reminders: RemindersService): Router {
  const router = Router();
  router.get('/', async (req, res) => {
    res.json({ data: await reminders.overview(getAuth(req)) });
  });
  router.put('/settings', async (req, res) => {
    await reminders.saveSettings(getAuth(req), validate(reminderSettingsSchema, req.body));
    res.status(204).end();
  });
  router.post('/hide', async (req, res) => {
    await reminders.hide(getAuth(req), validate(hideSchema, req.body).items);
    res.status(204).end();
  });
  router.post('/show-all', async (req, res) => {
    await reminders.showAll(getAuth(req));
    res.status(204).end();
  });
  return router;
}
