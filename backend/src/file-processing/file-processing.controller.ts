import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { promises as fs } from 'fs';
import { join } from 'path';
import type { Response } from 'express';
import { AuditLogService } from '../audit/audit-log.service';
import { PrismaService } from '../database/prisma.service';
import { FileProcessingService } from './file-processing.service';

@Controller('files')
export class FileProcessingController {
  constructor(
    private readonly fileProcessingService: FileProcessingService,
    private readonly prisma: PrismaService,
    private readonly auditLogService: AuditLogService
  ) {}

  @Post('exports/audit')
  async requestAuditExport(@Body('userId') userId: string) {
    try {
      return await this.fileProcessingService.queueAuditExport(userId);
    } catch (error) {
      await this.auditLogService.createErrorLog({
        userId,
        source: 'http',
        action: 'request_audit_export_failed',
        eventType: 'request',
        blockName: 'FileProcessingController.requestAuditExport',
        error,
        details: { userId }
      });
      throw error;
    }
  }

  @Get('exports')
  async getExports(@Query('userId') userId?: string) {
    try {
      const exports = await this.fileProcessingService.getExports(userId);
      return {
        success: true,
        exports
      };
    } catch (error) {
      await this.auditLogService.createErrorLog({
        userId: userId ?? null,
        source: 'http',
        action: 'get_exports_failed',
        eventType: 'request',
        blockName: 'FileProcessingController.getExports',
        error,
        details: { userId: userId ?? null }
      });
      throw error;
    }
  }

  @Get('exports/:id/download')
  async downloadExport(@Param('id', ParseIntPipe) id: number, @Res() res: Response) {
    try {
      const exportRecord = await this.prisma.fileExport.findUnique({ where: { id } });

      if (!exportRecord || exportRecord.status !== 'READY' || !exportRecord.filePath) {
        return res.status(404).json({ success: false, message: 'Export file not ready' });
      }

      if (exportRecord.fileName) {
        return res.download(exportRecord.filePath, exportRecord.fileName);
      }

      return res.download(exportRecord.filePath);
    } catch (error) {
      await this.auditLogService.createErrorLog({
        userId: null,
        source: 'http',
        action: 'download_export_failed',
        eventType: 'request',
        blockName: 'FileProcessingController.downloadExport',
        error,
        details: { exportId: id }
      });
      throw error;
    }
  }

  @Post('imports/chat-history')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: async (_req, _file, callback) => {
          const destination = process.env.IMPORTS_DIR ?? join(process.cwd(), 'data', 'imports');
          await fs.mkdir(destination, { recursive: true });
          callback(null, destination);
        },
        filename: (_req, file, callback) => {
          callback(null, `${Date.now()}-${file.originalname}`);
        }
      })
    })
  )
  async uploadChatHistory(
    @UploadedFile() file: Express.Multer.File,
    @Body('userId') userId: string,
    @Body('room') room: string
  ) {
    try {
      return await this.fileProcessingService.queueChatImport(
        userId,
        room || 'general',
        file.originalname,
        file.path
      );
    } catch (error) {
      await this.auditLogService.createErrorLog({
        userId,
        source: 'http',
        action: 'upload_chat_history_failed',
        eventType: 'request',
        blockName: 'FileProcessingController.uploadChatHistory',
        error,
        details: { room }
      });
      throw error;
    }
  }
}
