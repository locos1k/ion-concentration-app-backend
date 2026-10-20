import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { SESSION_COOKIE, SessionUser } from './session-user.js';
import { SessionService } from './session.service.js';

export type AuthenticatedRequest = Request & { user?: SessionUser };

async function loadUser(sessions: SessionService, request: AuthenticatedRequest): Promise<void> {
  const sessionId: string | undefined = request.cookies?.[SESSION_COOKIE];
  if (!sessionId) return;
  request.user = (await sessions.get(sessionId)) ?? undefined;
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly sessions: SessionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    await loadUser(this.sessions, request);
    if (!request.user) throw new UnauthorizedException();
    return true;
  }
}

@Injectable()
export class OptionalSessionGuard implements CanActivate {
  constructor(private readonly sessions: SessionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    await loadUser(this.sessions, context.switchToHttp().getRequest<AuthenticatedRequest>());
    return true;
  }
}
