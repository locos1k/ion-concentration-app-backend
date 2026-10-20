import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { Redis } from 'ioredis';
import { SessionPayload, SessionUser } from './session-user.js';

const KEY_PREFIX = 'session:';

@Injectable()
export class SessionService implements OnModuleDestroy {
  private readonly redis: Redis;
  readonly ttlSeconds: number;

  constructor(config: ConfigService) {
    this.redis = new Redis({
      host: config.get('REDIS_HOST', 'localhost'),
      port: Number(config.get('REDIS_PORT', 6379)),
    });
    this.ttlSeconds = Number(config.get('SESSION_TTL_SECONDS', 1200));
  }

  async create(user: SessionUser): Promise<string> {
    const sessionId = randomUUID();
    const payload: SessionPayload = {
      id: user.id,
      username: user.username,
      expiresAt: Math.floor(Date.now() / 1000) + this.ttlSeconds,
    };
    await this.redis.set(KEY_PREFIX + sessionId, JSON.stringify(payload), 'EX', this.ttlSeconds);
    return sessionId;
  }

  async get(sessionId: string): Promise<SessionUser | null> {
    const raw = await this.redis.get(KEY_PREFIX + sessionId);
    if (!raw) return null;
    const { id, username } = JSON.parse(raw) as SessionPayload;
    return { id, username };
  }

  async destroy(sessionId: string): Promise<void> {
    await this.redis.del(KEY_PREFIX + sessionId);
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit();
  }
}
