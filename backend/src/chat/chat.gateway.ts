// import { WebSocketGateway, SubscribeMessage, MessageBody, ConnectedSocket, WebSocketServer, OnGatewayConnection, OnGatewayDisconnect } from '@nestjs/websockets';
// import { ChatService } from './chat.service';
// import { CreateChatDto } from './dto/create-chat.dto';
// import { UpdateChatDto } from './dto/update-chat.dto';
// import { Socket , Server } from 'socket.io';
// // import { Server } from 'http';

// interface User {
//   id : string;
//   name : string;
// }

// @WebSocketGateway(4000 , {cors : {origin : "*"}})
// export class ChatGateway implements OnGatewayConnection , OnGatewayDisconnect {
//   // constructor(private readonly chatService: ChatService) {}
//   // @WebSocketServer() server : Server;
//   private users : User[] = []
//   handleConnection(client: Socket) {
//     const name = client.handshake.query.name as string;
//     this.users.push({name , id: client.id  });
//     client.broadcast.emit("user-joined", {name, message : `${name} joined the chat`})
//   }
//   handleDisconnect(client: Socket) {
//     const obj = this.users.find(user => user.id === client.id);
//     const index =  this.users.findIndex(user => user.id === client.id);

//     client.broadcast.emit('user-left', `${obj?.name} left the chat`)
//     if(index !== -1){
//       this.users.splice(index, 1);
//       return true;
//     }
//   }


//   @SubscribeMessage('conversation')
//   handleEvent(@ConnectedSocket() client  : Socket, @MessageBody() message : string) {
//     const obj = this.users.find(user => user.id === client.id);
//     client.broadcast.emit('conversation', {name : obj?.name , message})
//   }
 

// }




import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { AuditLogService } from '../audit/audit-log.service';
import { ChatService } from './chat.service';
// import { JoinRoomPayload, TypingPayload } from './chat.types';
import type { JoinRoomPayload, TypingPayload } from './chat.types';


@WebSocketGateway({
  cors: {
    origin: ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:8080', 'http://127.0.0.1:8080'],
    credentials: true
  }
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  constructor(
    private readonly chatService: ChatService,
    private readonly auditLogService: AuditLogService
  ) {}

  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(ChatGateway.name);

  async handleConnection(client: Socket) {
    try {
      await this.chatService.registerSocket(client.id);
      await this.auditLogService.createAuditLog({
        userId: client.id,
        source: 'socket',
        action: 'connect',
        eventType: 'connection',
        details: { socketId: client.id }
      });
      this.logger.log(`Socket connected: ${client.id}`);
      client.emit('connected', { socketId: client.id });
    } catch (error) {
      await this.auditLogService.createErrorLog({
        userId: client.id,
        source: 'socket',
        action: 'connect_failed',
        eventType: 'connection',
        blockName: 'ChatGateway.handleConnection',
        error,
        details: { socketId: client.id }
      });
      throw error;
    }
  }

  async handleDisconnect(client: Socket) {
    try {
      const user = await this.chatService.markOffline(client.id);

      if (user) {
        await this.auditLogService.createAuditLog({
          userId: user.id,
          source: 'socket',
          action: 'disconnect',
          eventType: 'connection',
          details: { username: user.username, room: user.room }
        });
        this.logger.log(`Socket disconnected: ${user.username} from ${user.room}`);
        this.server.to(user.room).emit('user_left', {
          message: `${user.username} left ${user.room}`
        });
        await this.emitRoomUsers(user.room);
      } else {
        this.logger.log(`Socket disconnected before room join: ${client.id}`);
      }
    } catch (error) {
      await this.auditLogService.createErrorLog({
        userId: client.id,
        source: 'socket',
        action: 'disconnect_failed',
        eventType: 'connection',
        blockName: 'ChatGateway.handleDisconnect',
        error,
        details: { socketId: client.id }
      });
      throw error;
    }
  }

  @SubscribeMessage('join_room')
  async handleJoinRoom(
    @MessageBody() payload: JoinRoomPayload,
    @ConnectedSocket() client: Socket
  ) {
    try {
      const username = this.cleanText(payload.username) || 'Anonymous';
      const room = this.cleanText(payload.room) || 'general';
      const { previousRoom, user } = await this.chatService.joinRoom(
        client.id,
        username,
        room
      );

      await this.auditLogService.createAuditLog({
        userId: user.id,
        source: 'socket',
        action: 'join_room',
        eventType: 'message',
        details: { username, room, previousRoom }
      });

      this.logger.log(
        `${username} joined room ${room}${previousRoom ? ` from ${previousRoom}` : ''}`
      );

      if (previousRoom) {
        client.leave(previousRoom);
        await this.emitRoomUsers(previousRoom);
      }

      client.join(room);

      const messages = await this.chatService.getRecentMessages(room);

      client.emit('room_joined', {
        user,
        messages
      });

      client.to(room).emit('user_joined', {
        message: `${username} joined ${room}`
      });

      await this.emitRoomUsers(room);
    } catch (error) {
      await this.auditLogService.createErrorLog({
        userId: client.id,
        source: 'socket',
        action: 'join_room_failed',
        eventType: 'message',
        blockName: 'ChatGateway.handleJoinRoom',
        error,
        details: { payload }
      });
      throw error;
    }
  }

  @SubscribeMessage('send_message')
  async handleSendMessage(
    @MessageBody() payload: { text: string },
    @ConnectedSocket() client: Socket
  ) {
    try {
      const text = this.cleanText(payload.text);

      if (!text) {
        return;
      }

      const message = await this.chatService.saveMessage(client.id, text);

      if (!message) {
        return;
      }

      await this.auditLogService.createAuditLog({
        userId: client.id,
        source: 'socket',
        action: 'send_message',
        eventType: 'message',
        details: { room: message.room, username: message.username, text: message.text }
      });

      this.logger.log(`Message in ${message.room} by ${message.username}: ${message.text}`);

      this.server.to(message.room).emit('receive_message', message);
    } catch (error) {
      await this.auditLogService.createErrorLog({
        userId: client.id,
        source: 'socket',
        action: 'send_message_failed',
        eventType: 'message',
        blockName: 'ChatGateway.handleSendMessage',
        error,
        details: { payload }
      });
      throw error;
    }
  }

  @SubscribeMessage('typing')
  async handleTyping(
    @MessageBody() payload: TypingPayload,
    @ConnectedSocket() client: Socket
  ) {
    try {
      const user = await this.chatService.getUserBySocketId(client.id);

      if (!user) {
        return;
      }

      await this.auditLogService.createAuditLog({
        userId: user.id,
        source: 'socket',
        action: 'typing',
        eventType: 'message',
        details: { room: user.room, username: user.username, isTyping: payload.isTyping }
      });

      client.to(user.room).emit('typing', {
        username: user.username,
        isTyping: payload.isTyping
      });
    } catch (error) {
      await this.auditLogService.createErrorLog({
        userId: client.id,
        source: 'socket',
        action: 'typing_failed',
        eventType: 'message',
        blockName: 'ChatGateway.handleTyping',
        error,
        details: { payload }
      });
      throw error;
    }
  }

  private async emitRoomUsers(room: string) {
    const users = await this.chatService.getRoomUsers(room);
    this.server.to(room).emit('room_users', users);
  }

  broadcastMessage(room: string, message: unknown) {
    this.server.to(room).emit('receive_message', message);
  }

  private cleanText(value?: string) {
    return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, 500) : '';
  }
}
