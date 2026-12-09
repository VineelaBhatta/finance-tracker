import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { type AuthUser, CurrentUser } from '../decorators/current-user.decorator.js';
import { Public } from '../decorators/public.decorator.js';
import { DemoService } from '../services/demo.service.js';

@Controller('demo')
export class DemoController {
  constructor(
    private readonly demo: DemoService,
    private readonly config: ConfigService,
  ) {}

  /** Lets the login page decide whether to show the "Try the demo" button. */
  @Public()
  @Get('status')
  status() {
    return { enabled: this.config.get<boolean>('DEMO_ENABLED') ?? false };
  }

  /** Loads sample data into the signed-in user's account, but only if it has no accounts yet. */
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(201)
  @Post('load')
  load(@CurrentUser() user: AuthUser) {
    return this.demo.load(user.id);
  }
}
