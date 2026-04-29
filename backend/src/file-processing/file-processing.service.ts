import { Injectable } from '@nestjs/common';
import { promises as fs } from 'fs';
import { join } from 'path';
import { Prisma } from '@prisma/client';
import { AuditLogService } from '../audit/audit-log.service';
import { PrismaService } from '../database/prisma.service';
import { QueueService } from '../queue/queue.service';

@Injectable()
export class FileProcessingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queueService: QueueService,
    private readonly auditLogService: AuditLogService
  ) {}

  private get exportsDir() {
    return process.env.EXPORTS_DIR ?? join(process.cwd(), 'data', 'exports');
  }

  private get importsDir() {
    return process.env.IMPORTS_DIR ?? join(process.cwd(), 'data', 'imports');
  }

  async ensureDirectories() {
    await fs.mkdir(this.exportsDir, { recursive: true });
    await fs.mkdir(this.importsDir, { recursive: true });
  }

  async queueAuditExport(userId: string) {
    await this.ensureDirectories();

    const exportRecord = await this.prisma.fileExport.create({
      data: {
        userId,
        exportType: 'audit-log',
        status: 'QUEUED'
      }
    });

    await this.auditLogService.createAuditLog({
      userId,
      source: 'http',
      action: 'queue_audit_export',
      eventType: 'request',
      details: { exportId: exportRecord.id }
    });

    await this.queueService.addAuditExportJob(
      'export-audit-logs',
      {
        exportId: exportRecord.id,
        userId
      },
      {
        attempts: 2,
        removeOnComplete: 20,
        removeOnFail: 20
      }
    );

    return exportRecord;
  }

  async getExports(userId?: string) {
    return this.prisma.fileExport.findMany({
      where: userId ? { userId } : undefined,
      orderBy: { requestedAt: 'desc' }
    });
  }

  async queueChatImport(userId: string, room: string, fileName: string, filePath: string) {
    await this.ensureDirectories();

    await this.auditLogService.createAuditLog({
      userId,
      source: 'http',
      action: 'queue_chat_import',
      eventType: 'request',
      details: { room, fileName }
    });

    await this.queueService.addChatImportJob(
      'import-chat-history',
      {
        userId,
        room,
        fileName,
        filePath
      },
      {
        attempts: 2,
        removeOnComplete: 20,
        removeOnFail: 20
      }
    );

    return {
      success: true,
      userId,
      room,
      fileName,
      status: 'QUEUED'
    };
  }

  toJsonValue(value: unknown): Prisma.InputJsonValue {
    return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
  }
}
