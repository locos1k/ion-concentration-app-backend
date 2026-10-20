import { Body, Controller, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { SESSION_COOKIE } from '../auth/session-user.js';
import { SessionService } from '../auth/session.service.js';
import { AuthService } from './auth.service.js';
import { LoginUserDto } from './dto/login-user.dto.js';
import { toUserResponse, UserResponseDto } from './dto/user-response.dto.js';

@ApiTags('Аутентификация')
@Controller('api/auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly sessions: SessionService,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Аутентификация',
    description: 'Проверяет логин и пароль, создаёт сессию в Redis и устанавливает куку sessionId.',
  })
  @ApiOkResponse({ type: UserResponseDto })
  @ApiUnauthorizedResponse({ description: 'Неверный логин или пароль' })
  async login(
    @Body() dto: LoginUserDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserResponseDto> {
    const { sessionId, user } = await this.authService.login(dto);
    response.cookie(SESSION_COOKIE, sessionId, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: this.sessions.ttlSeconds * 1000,
    });
    return toUserResponse(user);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Деавторизация',
    description: 'Удаляет сессию из Redis и очищает куку sessionId.',
  })
  @ApiNoContentResponse({ description: 'Сессия удалена' })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const sessionId: string | undefined = request.cookies?.[SESSION_COOKIE];
    if (sessionId) await this.authService.logout(sessionId);
    response.clearCookie(SESSION_COOKIE);
  }
}
