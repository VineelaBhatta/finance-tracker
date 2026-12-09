import { Body, Controller, HttpCode, NotFoundException, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthService, type AuthResult } from '../services/auth.service.js';
import { LoginDto, RegisterDto } from '../dto/auth.dto.js';
import { Public } from '../decorators/public.decorator.js';

export const REFRESH_COOKIE = 'refresh_token';
// Guessing credentials is the attack, so login, register and demo are tight.
const STRICT = { default: { limit: 10, ttl: 60_000 } };
// Refresh needs a valid secret cookie, and every page load or expiring token triggers one. A tight limit would lock out
// many people sharing one IP (an office, a school), so it is generous.
const REFRESH = { default: { limit: 60, ttl: 60_000 } };

@Public()
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Throttle(STRICT)
  @Post('register')
  async register(@Body() dto: RegisterDto, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.register(dto.email, dto.password));
  }

  @Throttle(STRICT)
  @HttpCode(200)
  @Post('login')
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.login(dto.email, dto.password));
  }

  @Throttle(REFRESH)
  @HttpCode(200)
  @Post('refresh')
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    try {
      return this.respond(res, await this.auth.refresh(req.cookies?.[REFRESH_COOKIE]));
    } catch (err) {
      res.clearCookie(REFRESH_COOKIE, this.cookieBase());
      throw err;
    }
  }

  /** Public demo sign-in: a throwaway account pre-filled with sample data. Disabled unless DEMO_ENABLED=true. */
  @Throttle(STRICT)
  @Post('demo')
  async demo(@Res({ passthrough: true }) res: Response) {
    if (!this.config.get<boolean>('DEMO_ENABLED')) throw new NotFoundException();
    return this.respond(res, await this.auth.startDemo());
  }

  @HttpCode(204)
  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.[REFRESH_COOKIE]);
    res.clearCookie(REFRESH_COOKIE, this.cookieBase());
  }

  private cookieBase() {
    return {
      httpOnly: true,
      secure: this.config.get<boolean | undefined>('COOKIE_SECURE') ?? this.config.get('NODE_ENV') === 'production',
      sameSite: this.config.getOrThrow<'lax' | 'strict' | 'none'>('COOKIE_SAMESITE'),
      path: this.config.getOrThrow<string>('COOKIE_PATH'),
    };
  }

  private respond(res: Response, result: AuthResult) {
    res.cookie(REFRESH_COOKIE, result.refreshToken, {
      ...this.cookieBase(),
      expires: result.refreshExpiresAt,
    });
    return { accessToken: result.accessToken, user: result.user };
  }
}
