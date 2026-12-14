import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Between,
  FindOptionsWhere,
  LessThanOrEqual,
  MoreThanOrEqual,
  Repository,
} from 'typeorm';
import { PublishSolutionDto } from './dto/publish-solution.dto.js';
import { Like } from './entities/like.entity.js';
import { Solution, SolutionStatus } from './entities/solution.entity.js';
import { FEED_BATCH_SIZE, FeedSessionService } from './feed-session.service.js';
import { SolutionMediaService } from './solution-media.service.js';
import { SolutionView } from './solution.model.js';

const MEDIA_BASE_URL =
  process.env.MEDIA_BASE_URL ?? 'http://localhost:9000/solution-assets';

const ALLOWED_TRANSITIONS: Record<SolutionStatus, SolutionStatus[]> = {
  draft: ['published', 'deleted'],
  published: ['deleted'],
  deleted: [],
};

function assertTransition(from: SolutionStatus, to: SolutionStatus): void {
  if (!ALLOWED_TRANSITIONS[from].includes(to)) {
    throw new ConflictException();
  }
}

@Injectable()
export class SolutionsService {
  constructor(
    @InjectRepository(Solution)
    private readonly solutionRepo: Repository<Solution>,
    @InjectRepository(Like)
    private readonly likeRepo: Repository<Like>,
    private readonly media: SolutionMediaService,
    private readonly feedSessions: FeedSessionService,
  ) {}

  async findFeed(
    feedId: string,
    id: number | undefined,
    next: boolean,
  ): Promise<{ view: SolutionView; position: number | undefined } | undefined> {
    let batch = await this.feedSessions.getBatch(feedId);
    let targetId: number | undefined;
    let position: number | undefined;

    if (id === undefined || next) {
      if (!batch?.length) {
        batch = await this.newFeedBatch();
        await this.feedSessions.saveBatch(feedId, batch);
      }
      const index = id === undefined ? -1 : batch.indexOf(id);
      if (id === undefined) {
        targetId = batch[0];
        position = 1;
      } else if (index === -1 || index === batch.length - 1) {
        // последняя карточка сотни (или id из чужой/устаревшей сотни) — новая сотня
        batch = await this.newFeedBatch();
        await this.feedSessions.saveBatch(feedId, batch);
        targetId = batch[0];
        position = 1;
      } else {
        targetId = batch[index + 1];
        position = index + 2;
      }
    } else {
      targetId = id;
      const index = batch?.indexOf(id) ?? -1;
      position = index >= 0 ? index + 1 : undefined;
    }

    if (targetId === undefined) return undefined;
    const entity = await this.solutionRepo.findOne({
      where: { id: targetId, status: 'published' },
      relations: { likes: true },
    });
    return entity ? { view: this.toView(entity), position } : undefined;
  }

  private async newFeedBatch(): Promise<number[]> {
    const rows = await this.solutionRepo
      .createQueryBuilder('s')
      .select('s.id', 'id')
      .where('s.status = :status', { status: 'published' })
      .orderBy('random()')
      .limit(FEED_BATCH_SIZE)
      .getRawMany<{ id: number }>();
    return rows.map((row) => row.id);
  }

  async getDraft(userId: number): Promise<SolutionView | undefined> {
    const entity = await this.solutionRepo.findOne({
      where: { status: 'draft', creatorId: userId },
      relations: { likes: true },
    });
    return entity ? this.toView(entity) : undefined;
  }

  async findPublished(
    min?: number,
    max?: number,
    page = 1,
    limit = 12,
  ): Promise<{ views: SolutionView[]; total: number }> {
    const where: FindOptionsWhere<Solution> = { status: 'published' };
    if (min !== undefined && max !== undefined) where.molarConcentration = Between(min, max);
    else if (min !== undefined) where.molarConcentration = MoreThanOrEqual(min);
    else if (max !== undefined) where.molarConcentration = LessThanOrEqual(max);

    const [entities, total] = await this.solutionRepo.findAndCount({
      where,
      order: { id: 'ASC' },
      relations: { likes: true },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { views: entities.map((s) => this.toView(s)), total };
  }

  async createDraftWithMedia(
    creatorId: number,
    substanceName: string,
    image: Express.Multer.File,
    video: Express.Multer.File,
  ): Promise<SolutionView> {
    const existing = await this.solutionRepo.findOne({ where: { status: 'draft', creatorId } });
    if (existing) throw new ConflictException();

    const uploaded: string[] = [];
    try {
      const imageKey = await this.media.upload(image, 'image');
      uploaded.push(imageKey);
      const videoKey = await this.media.upload(video, 'video');
      uploaded.push(videoKey);

      const saved = await this.solutionRepo.save(
        this.solutionRepo.create({
          substanceName,
          image: imageKey,
          video: videoKey,
          status: 'draft',
          creatorId,
        }),
      );
      return await this.loadView(saved.id);
    } catch (error) {
      await Promise.allSettled(uploaded.map((key) => this.media.remove(key)));
      throw error;
    }
  }

  async publish(userId: number, id: number, fields: PublishSolutionDto): Promise<SolutionView> {
    const entity = await this.findOwned(userId, id);
    assertTransition(entity.status, 'published');

    await this.solutionRepo.update(id, {
      description: fields.description,
      molarConcentration: fields.molarConcentration,
      ph: fields.ph,
      status: 'published',
      publishedAt: new Date(),
    });
    return this.loadView(id);
  }

  async remove(userId: number, id: number): Promise<void> {
    const entity = await this.findOwned(userId, id);
    assertTransition(entity.status, 'deleted');
    await this.solutionRepo.update(id, { status: 'deleted' });
  }

  async setLike(userId: number, id: number, value: 0 | 1): Promise<SolutionView> {
    const entity = await this.solutionRepo.findOne({
      where: { id, status: 'published' },
      relations: { likes: true },
    });
    if (!entity) throw new NotFoundException();

    const existing = entity.likes.find((like) => like.userId === userId);
    if (value === 1 && !existing) {
      await this.likeRepo.save(this.likeRepo.create({ userId, solutionId: id }));
    } else if (value === 0 && existing) {
      await this.likeRepo.delete(existing.id);
    }
    return this.loadView(id);
  }

  private async findOwned(userId: number, id: number): Promise<Solution> {
    const entity = await this.solutionRepo.findOne({ where: { id } });
    if (!entity || entity.status === 'deleted') {
      throw new NotFoundException();
    }
    if (entity.creatorId !== userId) {
      throw new ForbiddenException();
    }
    return entity;
  }

  private async loadView(id: number): Promise<SolutionView> {
    const entity = await this.solutionRepo.findOneOrFail({
      where: { id },
      relations: { likes: true },
    });
    return this.toView(entity);
  }

  private toView(s: Solution): SolutionView {
    return {
      id: s.id,
      substanceName: s.substanceName,
      molarConcentration: s.molarConcentration,
      description: s.description ?? '',
      ph: s.ph,
      image: s.image,
      video: s.video,
      likedBy: s.likes.map((like) => like.userId),
      status: s.status,
      creatorId: s.creatorId,
      imageUrl: s.image ? `${MEDIA_BASE_URL}/${s.image}` : null,
      videoUrl: s.video ? `${MEDIA_BASE_URL}/${s.video}` : null,
      likesCount: s.likes.length,
    };
  }
}
