import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import {
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { SessionUser } from '../auth/session-user.js';
import { OptionalSessionGuard, SessionGuard } from '../auth/session.guard.js';
import { CreateSolutionDto } from './dto/create-solution.dto.js';
import { LikeSolutionDto } from './dto/like-solution.dto.js';
import { PublishSolutionDto } from './dto/publish-solution.dto.js';
import { SolutionFeedQueryDto } from './dto/solution-feed-query.dto.js';
import { SolutionFiltersDto } from './dto/solution-filters.dto.js';
import { SolutionListResponseDto } from './dto/solution-list-response.dto.js';
import { SolutionResponseDto, toSolutionResponse } from './dto/solution-response.dto.js';
import { FEED_COOKIE, FeedSessionService } from './feed-session.service.js';
import { SolutionsService } from './solutions.service.js';

const MAX_MEDIA_SIZE = 50 * 1024 * 1024;

interface SolutionUploadFiles {
  image?: Express.Multer.File[];
  video?: Express.Multer.File[];
}

@ApiTags('Растворы')
@Controller('api/solutions')
export class SolutionsApiController {
  constructor(
    private readonly solutionsService: SolutionsService,
    private readonly feedSessions: FeedSessionService,
  ) {}

  @Get()
  @UseGuards(OptionalSessionGuard)
  @ApiOperation({
    summary: 'Список растворов',
    description:
      'Опубликованные растворы с фильтром по молярной концентрации (min, max) и пагинацией ' +
      '(page, limit; limit ограничен 100). Возвращает data, total, page, limit. ' +
      'Доступно гостю; для авторизованного пользователя заполняются признаки isCreator и isLiked.',
  })
  @ApiOkResponse({ type: SolutionListResponseDto })
  async getList(
    @Query() filters: SolutionFiltersDto,
    @CurrentUser() user?: SessionUser,
  ): Promise<SolutionListResponseDto> {
    const { views, total } = await this.solutionsService.findPublished(
      filters.min,
      filters.max,
      filters.page,
      filters.limit,
    );
    return {
      data: views.map((view) => toSolutionResponse(view, user?.id)),
      total,
      page: filters.page,
      limit: filters.limit,
    };
  }

  @Get('draft')
  @UseGuards(SessionGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Черновик текущего пользователя',
    description: 'Возвращает единственный черновик пользователя; идентификатор не указывается.',
  })
  @ApiOkResponse({ type: SolutionResponseDto })
  @ApiUnauthorizedResponse({ description: 'Нет активной сессии' })
  @ApiNotFoundResponse({ description: 'Черновика нет' })
  async getDraft(@CurrentUser() user: SessionUser): Promise<SolutionResponseDto> {
    const draft = await this.solutionsService.getDraft(user.id);
    if (!draft) throw new NotFoundException();
    return toSolutionResponse(draft, user.id);
  }

  @Get(['feed', 'feed/:id'])
  @UseGuards(OptionalSessionGuard)
  @ApiOperation({
    summary: 'Лента растворов',
    description:
      'Лента хранится в Redis: для сессии (кука feedId, создаётся автоматически, в том числе ' +
      'для гостя) формируется случайный набор из 100 неповторяющихся карточек. ' +
      'Без id возвращает первую карточку набора, с id и next=true — следующую; ' +
      'после 100-й карточки формируется новый набор. Ответ содержит порядковый номер feedPosition. ' +
      'С id без next возвращает раствор по id (прямая ссылка).',
  })
  @ApiParam({ name: 'id', required: false, description: 'Идентификатор раствора' })
  @ApiOkResponse({ type: SolutionResponseDto })
  @ApiNotFoundResponse({ description: 'Раствор не найден' })
  async getFeed(
    @Param('id', new ParseIntPipe({ optional: true })) id: number | undefined,
    @Query() query: SolutionFeedQueryDto,
    @CurrentUser() user: SessionUser | undefined,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SolutionResponseDto> {
    let feedId: string | undefined = request.cookies?.[FEED_COOKIE];
    if (!feedId) {
      feedId = randomUUID();
      response.cookie(FEED_COOKIE, feedId, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: this.feedSessions.ttlSeconds * 1000,
      });
    }
    const result = await this.solutionsService.findFeed(feedId, id, query.next ?? false);
    if (!result) throw new NotFoundException();
    return { ...toSolutionResponse(result.view, user?.id), feedPosition: result.position };
  }

  @Post()
  @UseGuards(SessionGuard)
  @ApiCookieAuth()
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'image', maxCount: 1 },
        { name: 'video', maxCount: 1 },
      ],
      { limits: { fileSize: MAX_MEDIA_SIZE } },
    ),
  )
  @ApiOperation({
    summary: 'Создание раствора',
    description:
      'Создаёт черновик от имени текущего пользователя: название, файл изображения и файл видео. ' +
      'Файлы сохраняются в MinIO, в БД — их имена. У пользователя может быть только один черновик.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['substanceName', 'image', 'video'],
      properties: {
        substanceName: { type: 'string', example: 'Азотная кислота' },
        image: { type: 'string', format: 'binary' },
        video: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiCreatedResponse({ type: SolutionResponseDto })
  @ApiUnauthorizedResponse({ description: 'Нет активной сессии' })
  async create(
    @CurrentUser() user: SessionUser,
    @Body() dto: CreateSolutionDto,
    @UploadedFiles() files?: SolutionUploadFiles,
  ): Promise<SolutionResponseDto> {
    const image = files?.image?.[0];
    const video = files?.video?.[0];
    if (!image || !video) throw new BadRequestException();
    const view = await this.solutionsService.createDraftWithMedia(
      user.id,
      dto.substanceName,
      image,
      video,
    );
    return toSolutionResponse(view, user.id);
  }

  @Put(':id/publish')
  @UseGuards(SessionGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Публикация раствора',
    description: 'Заполняет описание, молярную концентрацию и pH и переводит черновик в опубликованные.',
  })
  @ApiOkResponse({ type: SolutionResponseDto })
  @ApiUnauthorizedResponse({ description: 'Нет активной сессии' })
  @ApiForbiddenResponse({ description: 'Раствор принадлежит другому пользователю' })
  @ApiNotFoundResponse({ description: 'Раствор не найден' })
  async publish(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PublishSolutionDto,
  ): Promise<SolutionResponseDto> {
    return toSolutionResponse(await this.solutionsService.publish(user.id, id, dto), user.id);
  }

  @Delete(':id')
  @UseGuards(SessionGuard)
  @ApiCookieAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Удаление раствора',
    description: 'Логическое удаление: статус меняется на «удалён», запись остаётся в БД.',
  })
  @ApiNoContentResponse({ description: 'Раствор удалён' })
  @ApiUnauthorizedResponse({ description: 'Нет активной сессии' })
  @ApiForbiddenResponse({ description: 'Раствор принадлежит другому пользователю' })
  @ApiNotFoundResponse({ description: 'Раствор не найден' })
  async remove(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<void> {
    await this.solutionsService.remove(user.id, id);
  }

  @Post(':id/like')
  @UseGuards(SessionGuard)
  @ApiCookieAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Лайк',
    description: 'value = 1 ставит лайк от текущего пользователя, value = 0 отменяет его.',
  })
  @ApiOkResponse({ type: SolutionResponseDto })
  @ApiUnauthorizedResponse({ description: 'Нет активной сессии' })
  @ApiNotFoundResponse({ description: 'Раствор не найден' })
  async like(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: LikeSolutionDto,
  ): Promise<SolutionResponseDto> {
    return toSolutionResponse(await this.solutionsService.setLike(user.id, id, dto.value), user.id);
  }
}
