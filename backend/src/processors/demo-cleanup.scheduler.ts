import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import { CLEANUP_DEMO_USERS, MAINTENANCE_QUEUE } from '../config/queues.js';

const EVERY_6_HOURS = 6 * 60 * 60 * 1000;

/** When demo mode is on, schedules a repeating job that deletes demo accounts older than a day. */
@Injectable()
export class DemoCleanupScheduler implements OnModuleInit {
  constructor(
    @InjectQueue(MAINTENANCE_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    if (!this.config.get<boolean>('DEMO_ENABLED')) return;
    await this.queue.upsertJobScheduler(CLEANUP_DEMO_USERS, { every: EVERY_6_HOURS }, { name: CLEANUP_DEMO_USERS });
  }
}
