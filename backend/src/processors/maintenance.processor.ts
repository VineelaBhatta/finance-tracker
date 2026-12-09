import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { DataSource } from 'typeorm';
import { CLEANUP_DEMO_USERS, MAINTENANCE_QUEUE } from '../config/queues.js';

/** Housekeeping jobs. Deleting a user cascades to everything they own. */
@Processor(MAINTENANCE_QUEUE)
export class MaintenanceProcessor extends WorkerHost {
  private readonly logger = new Logger(MaintenanceProcessor.name);

  constructor(private readonly db: DataSource) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== CLEANUP_DEMO_USERS) return;
    const [, deleted] = await this.db.query("DELETE FROM users WHERE is_demo = true AND created_at < now() - interval '24 hours'");
    this.logger.log(`Removed ${deleted} expired demo user(s)`);
  }
}
