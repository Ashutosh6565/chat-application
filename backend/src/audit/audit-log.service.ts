import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';

type AuditPayload = {
  userId?: string | null;
  source: string;
  action: string;
  eventType: string;
  details?: Prisma.InputJsonValue | null;
};

type ErrorPayload = AuditPayload & {
  blockName: string;
  error: unknown;
};

@Injectable()
export class AuditLogService {
  private readonly logger = new Logger(AuditLogService.name);

  constructor(private readonly prisma: PrismaService) {}

  async createAuditLog(payload: AuditPayload) {
    return this.prisma.auditLog.create({
      data: {
        userId: payload.userId ?? null,
        source: payload.source,
        action: payload.action,
        eventType: payload.eventType,
        details: payload.details ?? Prisma.JsonNull
      }
    });
  }

  async createErrorLog(payload: ErrorPayload) {
    const auditLog = await this.createAuditLog({
      userId: payload.userId,
      source: payload.source,
      action: payload.action,
      eventType: 'error',
      details: payload.details ?? null
    });

    const normalizedError =
      payload.error instanceof Error ? payload.error : new Error(String(payload.error));

    return this.prisma.errorLog.create({
      data: {
        auditLogId: auditLog.id,
        blockName: payload.blockName,
        errorName: normalizedError.name,
        errorMessage: normalizedError.message,
        stack: normalizedError.stack,
        details: payload.details ?? Prisma.JsonNull
      }
    });
  }

  async getAuditLogs(limit = 50) {
    return this.prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        errors: true
      }
    });
  }

  async getErrorLogs(limit = 50) {
    return this.prisma.errorLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        auditLog: true
      }
    });
  }

  logFallback(message: string, error: unknown) {
    this.logger.error(message, error instanceof Error ? error.stack : String(error));
  }
}
