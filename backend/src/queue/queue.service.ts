import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { JobsOptions, Queue } from 'bullmq';
import IORedis from 'ioredis';
import { AUDIT_EXPORT_QUEUE, CHAT_IMPORT_QUEUE } from './queue.constants';

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly connection = new IORedis({
    host: process.env.REDIS_HOST ?? '127.0.0.1',
    port: Number(process.env.REDIS_PORT ?? 6379),
    maxRetriesPerRequest: null
  });

  readonly auditExportQueue = new Queue(AUDIT_EXPORT_QUEUE, {
    connection: this.connection
  });

  readonly chatImportQueue = new Queue(CHAT_IMPORT_QUEUE, {
    connection: this.connection
  });

  async addAuditExportJob(name: string, data: Record<string, unknown>, options?: JobsOptions) {
    return this.auditExportQueue.add(name, data, options);
  }

  async addChatImportJob(name: string, data: Record<string, unknown>, options?: JobsOptions) {
    return this.chatImportQueue.add(name, data, options);
  }

  async onModuleDestroy() {
    await this.auditExportQueue.close();
    await this.chatImportQueue.close();
    await this.connection.quit();
  }
}
