import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Worker } from 'bullmq';
import { promises as fs } from 'fs';
import { join } from 'path';
import IORedis from 'ioredis';
import { AuditLogService } from '../audit/audit-log.service';
import { ChatService } from '../chat/chat.service';
import { PrismaService } from '../database/prisma.service';
import { AUDIT_EXPORT_QUEUE, CHAT_IMPORT_QUEUE } from '../queue/queue.constants';

@Injectable()
export class FileProcessingWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FileProcessingWorker.name);
  private readonly connection = new IORedis({
    host: process.env.REDIS_HOST ?? '127.0.0.1',
    port: Number(process.env.REDIS_PORT ?? 6379),
    maxRetriesPerRequest: null
  });

  private auditExportWorker?: Worker;
  private chatImportWorker?: Worker;

  constructor(
    private readonly prisma: PrismaService,
    private readonly chatService: ChatService,
    private readonly auditLogService: AuditLogService
  ) {}

  private get exportsDir() {
    return process.env.EXPORTS_DIR ?? join(process.cwd(), 'data', 'exports');
  }

  async onModuleInit() {
    this.auditExportWorker = new Worker(
      AUDIT_EXPORT_QUEUE,
      async (job) => {
        const exportId = Number(job.data.exportId);
        const userId = String(job.data.userId);

        await this.prisma.fileExport.update({
          where: { id: exportId },
          data: { status: 'PROCESSING' }
        });

        try {
          const logs = await this.prisma.auditLog.findMany({
            where: { userId },
            orderBy: { createdAt: 'asc' },
            include: { errors: true }
          });

          const fileName = `audit-export-${userId}-${Date.now()}.json`;
          const filePath = join(this.exportsDir, fileName);
          await fs.mkdir(this.exportsDir, { recursive: true });
          await fs.writeFile(filePath, JSON.stringify(logs, null, 2), 'utf-8');

          await this.prisma.fileExport.update({
            where: { id: exportId },
            data: {
              status: 'READY',
              fileName,
              filePath,
              completedAt: new Date()
            }
          });

          await this.auditLogService.createAuditLog({
            userId,
            source: 'worker',
            action: 'audit_export_ready',
            eventType: 'file_export',
            details: { exportId, fileName }
          });

          return { fileName };
        } catch (error) {
          await this.prisma.fileExport.update({
            where: { id: exportId },
            data: {
              status: 'FAILED',
              errorMessage: error instanceof Error ? error.message : String(error)
            }
          });

          await this.auditLogService.createErrorLog({
            userId,
            source: 'worker',
            action: 'audit_export_failed',
            eventType: 'file_export',
            blockName: 'FileProcessingWorker.auditExportWorker',
            error,
            details: { exportId }
          });

          throw error;
        }
      },
      { connection: this.connection }
    );

    this.chatImportWorker = new Worker(
      CHAT_IMPORT_QUEUE,
      async (job) => {
        const userId = String(job.data.userId);
        const room = String(job.data.room);
        const fileName = String(job.data.fileName);
        const filePath = String(job.data.filePath);

        try {
          const fileContents = await fs.readFile(filePath, 'utf-8');
          const lines = fileContents.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

          for (const line of lines) {
            await this.chatService.saveImportedMessage(userId, room, line, fileName);
          }

          await this.auditLogService.createAuditLog({
            userId,
            source: 'worker',
            action: 'chat_import_completed',
            eventType: 'file_import',
            details: { room, fileName, count: lines.length }
          });

          return { count: lines.length };
        } catch (error) {
          await this.auditLogService.createErrorLog({
            userId,
            source: 'worker',
            action: 'chat_import_failed',
            eventType: 'file_import',
            blockName: 'FileProcessingWorker.chatImportWorker',
            error,
            details: { room, fileName }
          });
          throw error;
        }
      },
      { connection: this.connection }
    );
  }

  async onModuleDestroy() {
    await this.auditExportWorker?.close();
    await this.chatImportWorker?.close();
    await this.connection.quit();
  }
}
