import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { Redis } from 'ioredis';
import { SessionUser } from './session-user.js';
import { CREATE_SESSION_LUA, DESTROY_SESSION_LUA, GET_SESSION_LUA } from './session.scripts.js';

const KEY_PREFIX = 'session:';

interface SessionRedis extends Redis {
  createSession(key: string, id: number, username: string, ttlSeconds: number): Promise<number>;
  getSession(key: string): Promise<[string | null, string | null]>;
  destroySession(key: string): Promise<number>;
}

@Injectable()
export class SessionService implements OnModuleDestroy {
  private readonly redis: SessionRedis;
  readonly ttlSeconds: number;

  constructor(config: ConfigService) {
    this.redis = new Redis({
      host: config.get('REDIS_HOST', 'localhost'),
      port: Number(config.get('REDIS_PORT', 6379)),
    }) as SessionRedis;
    this.redis.defineCommand('createSession', { numberOfKeys: 1, lua: CREATE_SESSION_LUA });
    this.redis.defineCommand('getSession', { numberOfKeys: 1, lua: GET_SESSION_LUA });
    this.redis.defineCommand('destroySession', { numberOfKeys: 1, lua: DESTROY_SESSION_LUA });
    this.ttlSeconds = Number(config.get('SESSION_TTL_SECONDS', 1200));
  }

  async create(user: SessionUser): Promise<string> {
    const sessionId = randomUUID();
    await this.redis.createSession(KEY_PREFIX + sessionId, user.id, user.username, this.ttlSeconds);
    return sessionId;
  }

  async get(sessionId: string): Promise<SessionUser | null> {
    const [id, username] = await this.redis.getSession(KEY_PREFIX + sessionId);
    if (id === null || username === null) return null;
    return { id: Number(id), username };
  }

  async destroy(sessionId: string): Promise<void> {
    await this.redis.destroySession(KEY_PREFIX + sessionId);
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit();
  }
}
