import type { CookieOptions, Request, Response } from 'express';
import type { NewSession } from './auth.types.js';

export class SessionCookie {
  private readonly name: string;
  private readonly options: CookieOptions;

  constructor(secure: boolean) {
    // Browsers accept a __Host- cookie only over HTTPS and only from this exact host.
    this.name = secure ? '__Host-fv_session' : 'fv_session';
    this.options = { httpOnly: true, secure, sameSite: 'strict', path: '/' };
  }

  read(req: Request): string | undefined {
    const prefix = `${this.name}=`;
    const pair = req.headers.cookie?.split(';').find((part) => part.trim().startsWith(prefix));
    return pair?.trim().slice(prefix.length) || undefined;
  }

  write(res: Response, session: NewSession): void {
    res.cookie(this.name, session.token, { ...this.options, maxAge: session.maxAgeMs });
  }

  clear(res: Response): void {
    res.clearCookie(this.name, this.options);
  }
}
