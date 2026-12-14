import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

export const FEED_COOKIE = 'feedId';
export const FEED_BATCH_SIZE = 100;

const KEY_PREFIX = 'feed:';

@Injectable()
export class FeedSessionService implements OnModuleDestroy {
  private readonly redis: Redis;
  readonly ttlSeconds: number;

  constructor(config: ConfigService) {
    this.redis = new Redis({
      host: config.get('REDIS_HOST', 'localhost'),
      port: Number(config.get('REDIS_PORT', 6379)),
    });
    this.ttlSeconds = Number(config.get('FEED_TTL_SECONDS', 1200));
  }

  async getBatch(feedId: string): Promise<number[] | null> {
    const raw = await this.redis.get(KEY_PREFIX + feedId);
    if (!raw) return null;
    await this.redis.expire(KEY_PREFIX + feedId, this.ttlSeconds);
    return JSON.parse(raw) as number[];
  }

  async saveBatch(feedId: string, ids: number[]): Promise<void> {
    await this.redis.set(KEY_PREFIX + feedId, JSON.stringify(ids), 'EX', this.ttlSeconds);
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit();
  }
}