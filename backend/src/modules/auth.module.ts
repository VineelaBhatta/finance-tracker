import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CategoriesModule } from './categories.module.js';
import { DemoModule } from './demo.module.js';
import { UsersModule } from './users.module.js';
import { AuthController } from '../controllers/auth.controller.js';
import { AuthService } from '../services/auth.service.js';
import { JwtAuthGuard } from '../guards/jwt-auth.guard.js';
import { RefreshToken } from '../entities/refresh-token.entity.js';

@Module({
  imports: [JwtModule.register({}), TypeOrmModule.forFeature([RefreshToken]), UsersModule, CategoriesModule, DemoModule],
  controllers: [AuthController],
  providers: [AuthService, { provide: APP_GUARD, useClass: JwtAuthGuard }],
})
export class AuthModule {}
