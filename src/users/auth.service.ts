import { Injectable, UnauthorizedException } from '@nestjs/common';
import { SessionService } from '../auth/session.service.js';
import { LoginUserDto } from './dto/login-user.dto.js';
import { verifyPassword } from './password.js';
import { UsersService } from './users.service.js';
import { User } from '../solutions/entities/user.entity.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly sessions: SessionService,
  ) {}

  async login(dto: LoginUserDto): Promise<{ sessionId: string; user: User }> {
    const user = await this.usersService.findByUsername(dto.username);
    if (!user || !(await verifyPassword(dto.password, user.password))) {
      throw new UnauthorizedException();
    }
    const sessionId = await this.sessions.create({ id: user.id, username: user.username });
    return { sessionId, user };
  }

  async logout(sessionId: string): Promise<void> {
    await this.sessions.destroy(sessionId);
  }
}
