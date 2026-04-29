import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { promises as fs } from 'fs';
import { extname, join } from 'path';
import { AuditLogService } from '../audit/audit-log.service';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';

@Controller('chat')
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly auditLogService: AuditLogService,
    private readonly chatGateway: ChatGateway
  ) {}

  @Get('health')
  async getHealth() {
    try {
      await this.auditLogService.createAuditLog({
        userId: 'http-anonymous',
        source: 'http',
        action: 'health_check',
        eventType: 'request',
        details: { route: '/chat/health' }
      });

      return {
        success: true,
        message: 'Chat backend is running'
      };
    } catch (error) {
      await this.auditLogService.createErrorLog({
        userId: 'http-anonymous',
        source: 'http',
        action: 'health_check_failed',
        eventType: 'request',
        blockName: 'ChatController.getHealth',
        error,
        details: { route: '/chat/health' }
      });
      throw error;
    }
  }

  @Get('overview')
  async getOverview() {
    try {
      const overview = await this.chatService.getChatOverview();
      await this.auditLogService.createAuditLog({
        userId: 'http-anonymous',
        source: 'http',
        action: 'get_overview',
        eventType: 'request',
        details: { route: '/chat/overview' }
      });

      return {
        success: true,
        overview
      };
    } catch (error) {
      await this.auditLogService.createErrorLog({
        userId: 'http-anonymous',
        source: 'http',
        action: 'get_overview_failed',
        eventType: 'request',
        blockName: 'ChatController.getOverview',
        error,
        details: { route: '/chat/overview' }
      });
      throw error;
    }
  }

  @Get('messages/:room')
  async getMessages(
    @Param('room') room: string,
    @Query('limit') limit?: string
  ) {
    try {
      const parsedLimit = Number(limit ?? 50);
      const messages = await this.chatService.getRecentMessages(room, parsedLimit);
      await this.auditLogService.createAuditLog({
        userId: 'http-anonymous',
        source: 'http',
        action: 'get_messages',
        eventType: 'request',
        details: { route: '/chat/messages/:room', room, limit: parsedLimit }
      });

      return {
        success: true,
        room,
        count: messages.length,
        messages
      };
    } catch (error) {
      await this.auditLogService.createErrorLog({
        userId: 'http-anonymous',
        source: 'http',
        action: 'get_messages_failed',
        eventType: 'request',
        blockName: 'ChatController.getMessages',
        error,
        details: { route: '/chat/messages/:room', room, limit: Number(limit ?? 50) }
      });
      throw error;
    }
  }

  @Get('users/:room')
  async getUsers(@Param('room') room: string) {
    try {
      const users = await this.chatService.getRoomUsers(room);
      await this.auditLogService.createAuditLog({
        userId: 'http-anonymous',
        source: 'http',
        action: 'get_users',
        eventType: 'request',
        details: { route: '/chat/users/:room', room }
      });

      return {
        success: true,
        room,
        count: users.length,
        users
      };
    } catch (error) {
      await this.auditLogService.createErrorLog({
        userId: 'http-anonymous',
        source: 'http',
        action: 'get_users_failed',
        eventType: 'request',
        blockName: 'ChatController.getUsers',
        error,
        details: { route: '/chat/users/:room', room }
      });
      throw error;
    }
  }

  @Get('sessions')
  async getSessions(
    @Query('room') room?: string,
    @Query('limit') limit?: string
  ) {
    try {
      const parsedLimit = Number(limit ?? 50);
      const sessions = await this.chatService.getRecentSessionLogs(room, parsedLimit);
      await this.auditLogService.createAuditLog({
        userId: 'http-anonymous',
        source: 'http',
        action: 'get_sessions',
        eventType: 'request',
        details: { route: '/chat/sessions', room: room ?? null, limit: parsedLimit }
      });

      return {
        success: true,
        room: room ?? null,
        count: sessions.length,
        sessions
      };
    } catch (error) {
      await this.auditLogService.createErrorLog({
        userId: 'http-anonymous',
        source: 'http',
        action: 'get_sessions_failed',
        eventType: 'request',
        blockName: 'ChatController.getSessions',
        error,
        details: { route: '/chat/sessions', room: room ?? null, limit: Number(limit ?? 50) }
      });
      throw error;
    }
  }

  @Get('audit-logs')
  async getAuditLogs(@Query('limit') limit?: string) {
    try {
      const parsedLimit = Number(limit ?? 50);
      const logs = await this.auditLogService.getAuditLogs(parsedLimit);
      return {
        success: true,
        count: logs.length,
        logs
      };
    } catch (error) {
      await this.auditLogService.createErrorLog({
        userId: 'http-anonymous',
        source: 'http',
        action: 'get_audit_logs_failed',
        eventType: 'request',
        blockName: 'ChatController.getAuditLogs',
        error,
        details: { route: '/chat/audit-logs', limit: Number(limit ?? 50) }
      });
      throw error;
    }
  }

  @Get('errors')
  async getErrorLogs(@Query('limit') limit?: string) {
    try {
      const parsedLimit = Number(limit ?? 50);
      const errors = await this.auditLogService.getErrorLogs(parsedLimit);
      return {
        success: true,
        count: errors.length,
        errors
      };
    } catch (error) {
      await this.auditLogService.createErrorLog({
        userId: 'http-anonymous',
        source: 'http',
        action: 'get_error_logs_failed',
        eventType: 'request',
        blockName: 'ChatController.getErrorLogs',
        error,
        details: { route: '/chat/errors', limit: Number(limit ?? 50) }
      });
      throw error;
    }
  }

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: async (_req, _file, callback) => {
          const destination = process.env.CHAT_FILES_DIR ?? join(process.cwd(), 'data', 'chat-files');
          await fs.mkdir(destination, { recursive: true });
          callback(null, destination);
        },
        filename: (_req, file, callback) => {
          const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${extname(file.originalname)}`;
          callback(null, uniqueName);
        }
      })
    })
  )
  async uploadChatFile(
    @UploadedFile() file: Express.Multer.File,
    @Body('socketId') socketId: string
  ) {
    try {
      if (!file || !socketId) {
        return {
          success: false,
          message: 'File and socket ID are required.'
        };
      }

      const savedMessage = await this.chatService.saveFileMessage(
        socketId,
        file.originalname,
        `/uploads/${file.filename}`,
        file.mimetype
      );

      if (!savedMessage) {
        return {
          success: false,
          message: 'Join a room before sending a file.'
        };
      }

      await this.auditLogService.createAuditLog({
        userId: socketId,
        source: 'http',
        action: 'upload_chat_file',
        eventType: 'request',
        details: {
          fileName: file.originalname,
          mimeType: file.mimetype,
          room: savedMessage.room
        }
      });

      this.chatGateway.broadcastMessage(savedMessage.room, savedMessage);

      return {
        success: true,
        message: savedMessage
      };
    } catch (error) {
      await this.auditLogService.createErrorLog({
        userId: socketId ?? null,
        source: 'http',
        action: 'upload_chat_file_failed',
        eventType: 'request',
        blockName: 'ChatController.uploadChatFile',
        error,
        details: {
          socketId: socketId ?? null,
          fileName: file?.originalname ?? null
        }
      });
      throw error;
    }
  }
}
