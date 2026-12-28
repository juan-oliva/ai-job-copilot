import { createHash, randomBytes } from 'node:crypto';
import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request, Response } from 'express';

const COOKIE = 'session';
const COOKIE_PATTERN = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{43})(?:;|$)`);
export const SESSION_MS = 24 * 60 * 60 * 1000;

/** Keeps the visitor's session, or starts one, for another 24 hours. Returns its hash. */
export function startSession(request: Request, response: Response): string {
  const token = readToken(request) ?? randomBytes(32).toString('base64url');
  response.cookie(COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    maxAge: SESSION_MS,
  });
  const hash = hashOf(token);
  response.locals.sessionHash = hash;
  return hash;
}

/** The hash of the visitor's session, or null without one. */
export const SessionHash = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const http = context.switchToHttp();
  const started = http.getResponse<Response>().locals.sessionHash as string | undefined;
  if (started) return started;
  const token = readToken(http.getRequest<Request>());
  return token ? hashOf(token) : null;
});

function readToken(request: Request): string | undefined {
  return COOKIE_PATTERN.exec(request.headers.cookie ?? '')?.[1];
}

/** Only the hash is stored, so a leaked database gives access to no session. */
function hashOf(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
