import { Module } from '@nestjs/common';
import { OptionalSessionGuard, SessionGuard } from './session.guard.js';
import { SessionService } from './session.service.js';

@Module({
  providers: [SessionService, SessionGuard, OptionalSessionGuard],
  exports: [SessionService, SessionGuard, OptionalSessionGuard],
})
export class AuthModule {}
