import { Controller, Get, NotFoundException } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../decorators/current-user.decorator.js';
import { UsersService } from '../services/users.service.js';

@Controller('me')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  async me(@CurrentUser() auth: AuthUser) {
    const user = await this.users.findById(auth.id);
    if (!user) throw new NotFoundException();
    return { id: user.id, email: user.email, createdAt: user.createdAt };
  }
}
