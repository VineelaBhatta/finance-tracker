import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as argon2 from 'argon2';
import { IsNull, Repository } from 'typeorm';
import type { User } from '../entities/user.entity.js';
import { CategoriesService } from './categories.service.js';
import { DemoService } from './demo.service.js';
import { UsersService } from './users.service.js';
import { RefreshToken } from '../entities/refresh-token.entity.js';

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
  user: { id: string; email: string };
}

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  // Verified against when the email is unknown, so login timing doesn't reveal which emails exist.
  private dummyHash?: Promise<string>;

  constructor(
    private readonly users: UsersService,
    private readonly categories: CategoriesService,
    private readonly demo: DemoService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    @InjectRepository(RefreshToken) private readonly tokens: Repository<RefreshToken>,
  ) {}

  async register(email: string, password: string): Promise<AuthResult> {
    if (await this.users.findByEmail(email)) {
      throw new ConflictException('Email already registered');
    }
    const user = await this.users.create(email, await argon2.hash(password));
    await this.categories.seedDefaults(user.id);
    return this.issue(user);
  }

  /** A throwaway account with sample data, so visitors can explore without signing up. */
  async startDemo(): Promise<AuthResult> {
    const email = `demo-${randomUUID()}@demo.invalid`;
    const password = randomBytes(24).toString('base64url'); // never shown: the demo user is only ever signed in directly
    const user = await this.users.create(email, await argon2.hash(password), true);
    await this.categories.seedDefaults(user.id);
    await this.demo.load(user.id);
    return this.issue(user);
  }

  async login(email: string, password: string): Promise<AuthResult> {
    const user = await this.users.findByEmail(email);
    const hash = user?.passwordHash ?? (await this.getDummyHash());
    const ok = await argon2.verify(hash, password);
    if (!user || !ok) throw new UnauthorizedException('Invalid credentials');
    return this.issue(user);
  }

  async refresh(rawToken: string | undefined): Promise<AuthResult> {
    if (!rawToken) throw new UnauthorizedException();
    const stored = await this.tokens.findOne({
      where: { tokenHash: this.hashToken(rawToken) },
      relations: { user: true },
    });
    if (!stored) throw new UnauthorizedException();

    if (stored.revokedAt) {
      // A rotated token was presented again: assume theft and kill every session.
      await this.revokeAllForUser(stored.userId);
      throw new UnauthorizedException();
    }
    if (stored.expiresAt.getTime() <= Date.now()) throw new UnauthorizedException();

    // Atomic claim: only one concurrent request can rotate this token.
    const claimed = await this.tokens.update(
      { id: stored.id, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    if (!claimed.affected) throw new UnauthorizedException();

    return this.issue(stored.user);
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    await this.tokens.update(
      { tokenHash: this.hashToken(rawToken), revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  private revokeAllForUser(userId: string) {
    return this.tokens.update({ userId, revokedAt: IsNull() }, { revokedAt: new Date() });
  }

  private async issue(user: User): Promise<AuthResult> {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, email: user.email },
      {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: this.config.getOrThrow<string>('JWT_ACCESS_TTL') as never,
      },
    );
    const refreshToken = randomBytes(48).toString('base64url');
    const days = this.config.getOrThrow<number>('JWT_REFRESH_TTL_DAYS');
    const refreshExpiresAt = new Date(Date.now() + days * DAY_MS);
    await this.tokens.save(
      this.tokens.create({
        userId: user.id,
        tokenHash: this.hashToken(refreshToken),
        expiresAt: refreshExpiresAt,
        revokedAt: null,
      }),
    );
    return {
      accessToken,
      refreshToken,
      refreshExpiresAt,
      user: { id: user.id, email: user.email },
    };
  }

  private hashToken(token: string) {
    return createHmac('sha256', this.config.getOrThrow<string>('JWT_REFRESH_SECRET'))
      .update(token)
      .digest('hex');
  }

  private getDummyHash() {
    this.dummyHash ??= argon2.hash('dummy-password-for-timing');
    return this.dummyHash;
  }
}
