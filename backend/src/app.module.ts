import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './modules/auth.module.js';
import { validateEnv } from './config/env.validation.js';
import { AccountsModule } from './modules/accounts.module.js';
import { BudgetsModule } from './modules/budgets.module.js';
import { CategoriesModule } from './modules/categories.module.js';
import { DashboardModule } from './modules/dashboard.module.js';
import { DemoModule } from './modules/demo.module.js';
import { HealthModule } from './modules/health.module.js';
import { ImportsModule } from './modules/imports.module.js';
import { RulesModule } from './modules/rules.module.js';
import { TransactionsModule } from './modules/transactions.module.js';
import { UsersModule } from './modules/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
      validate: validateEnv,
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.getOrThrow<string>('POSTGRES_HOST'),
        port: config.getOrThrow<number>('POSTGRES_PORT'),
        username: config.getOrThrow<string>('POSTGRES_USER'),
        password: config.getOrThrow<string>('POSTGRES_PASSWORD'),
        database: config.getOrThrow<string>('POSTGRES_DB'),
        autoLoadEntities: true,
        // Schema changes go through migrations (added in Phase 1), never synchronize.
        synchronize: false,
      }),
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.getOrThrow<string>('REDIS_HOST'),
          port: config.getOrThrow<number>('REDIS_PORT'),
          db: config.getOrThrow<number>('REDIS_DB'),
        },
      }),
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    HealthModule,
    UsersModule,
    AuthModule,
    AccountsModule,
    CategoriesModule,
    RulesModule,
    TransactionsModule,
    ImportsModule,
    DashboardModule,
    BudgetsModule,
    DemoModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
