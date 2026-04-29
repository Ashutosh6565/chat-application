import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ChatMessagePayload, ChatUserSummary, SessionEventType } from './chat.types';
import { ChatMessage, ChatMessageDocument } from './schemas/chat-message.schema';
import { ChatSession, ChatSessionDocument } from './schemas/chat-session.schema';
import { ChatUser, ChatUserDocument } from './schemas/chat-user.schema';

@Injectable()
export class ChatService {
  constructor(
    @InjectModel(ChatUser.name)
    private readonly chatUserModel: Model<ChatUserDocument>,
    @InjectModel(ChatMessage.name)
    private readonly chatMessageModel: Model<ChatMessageDocument>,
    @InjectModel(ChatSession.name)
    private readonly chatSessionModel: Model<ChatSessionDocument>
  ) {}

  async registerSocket(socketId: string) {
    return this.chatUserModel.findOneAndUpdate(
      { socketId },
      { socketId, isOnline: false, lastSeenAt: new Date() },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
  }

  async joinRoom(socketId: string, username: string, room: string) {
    const previousUser = await this.chatUserModel.findOne({ socketId }).lean();

    const user = await this.chatUserModel.findOneAndUpdate(
      { socketId },
      {
        socketId,
        username,
        currentRoom: room,
        isOnline: true,
        lastSeenAt: new Date()
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    await this.logSessionEvent(socketId, username, room, 'joined');

    if (previousUser?.currentRoom && previousUser.currentRoom !== room) {
      await this.logSessionEvent(
        socketId,
        username,
        previousUser.currentRoom,
        'switched'
      );
    }

    return {
      previousRoom:
        previousUser?.currentRoom && previousUser.currentRoom !== room
          ? previousUser.currentRoom
          : null,
      user: this.toUserSummary(user)
    };
  }

  async markOffline(socketId: string) {
    const user = await this.chatUserModel.findOneAndUpdate(
      { socketId },
      { isOnline: false, lastSeenAt: new Date() },
      { new: true }
    );

    if (user?.currentRoom) {
      await this.logSessionEvent(socketId, user.username, user.currentRoom, 'left');
    }

    return user ? this.toUserSummary(user) : null;
  }

  async saveMessage(socketId: string, text: string) {
    const user = await this.chatUserModel.findOne({ socketId }).lean();

    if (!user?.currentRoom || !user.username) {
      return null;
    }

    const message = await this.chatMessageModel.create({
      socketId,
      username: user.username,
      room: user.currentRoom,
      text
    });

    return this.toMessagePayload(message);
  }

  async saveFileMessage(socketId: string, fileName: string, fileUrl: string, fileMimeType: string) {
    const user = await this.chatUserModel.findOne({ socketId }).lean();

    if (!user?.currentRoom || !user.username) {
      return null;
    }

    const message = await this.chatMessageModel.create({
      socketId,
      username: user.username,
      room: user.currentRoom,
      text: `Shared a file: ${fileName}`,
      fileName,
      fileUrl,
      fileMimeType
    });

    return this.toMessagePayload(message);
  }

  async saveImportedMessage(userId: string, room: string, text: string, sourceName: string) {
    const message = await this.chatMessageModel.create({
      socketId: `import-${userId}`,
      username: userId,
      room,
      text: `[Imported from ${sourceName}] ${text}`
    });

    return this.toMessagePayload(message);
  }

  async getRecentMessages(room: string, limit = 50) {
    const messages = await this.chatMessageModel
      .find({ room })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return messages.reverse().map((message) => this.toMessagePayload(message));
  }

  async getRoomUsers(room: string) {
    const users = await this.chatUserModel
      .find({ currentRoom: room, isOnline: true })
      .sort({ username: 1 })
      .lean();

    return users.map((user) => this.toUserSummary(user));
  }

  async getUserBySocketId(socketId: string) {
    const user = await this.chatUserModel.findOne({ socketId }).lean();
    return user ? this.toUserSummary(user) : null;
  }

  async getRecentSessionLogs(room?: string, limit = 50) {
    const query = room ? { room } : {};
    const sessions = await this.chatSessionModel
      .find(query)
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return sessions.map((session) => ({
      id: String(session._id),
      socketId: session.socketId,
      username: session.username,
      room: session.room,
      eventType: session.eventType,
      createdAt: new Date(session.createdAt).toISOString()
    }));
  }

  async getChatOverview() {
    const [onlineUsers, totalMessages, totalSessions, activeRooms] = await Promise.all([
      this.chatUserModel.countDocuments({ isOnline: true }),
      this.chatMessageModel.countDocuments(),
      this.chatSessionModel.countDocuments(),
      this.chatUserModel.distinct('currentRoom', { isOnline: true })
    ]);

    return {
      onlineUsers,
      totalMessages,
      totalSessions,
      activeRooms
    };
  }

  private async logSessionEvent(
    socketId: string,
    username: string,
    room: string,
    eventType: SessionEventType
  ) {
    await this.chatSessionModel.create({
      socketId,
      username,
      room,
      eventType
    });
  }

  private toUserSummary(user: Pick<ChatUser, 'socketId' | 'username' | 'currentRoom'>) {
    return {
      id: user.socketId,
      username: user.username,
      room: user.currentRoom
    };
  }

  private toMessagePayload(
    message: {
      _id: unknown;
      text: string;
      username: string;
      room: string;
      createdAt: Date;
      fileName?: string | null;
      fileUrl?: string | null;
      fileMimeType?: string | null;
    }
  ): ChatMessagePayload {
    return {
      id: String(message._id),
      text: message.text,
      username: message.username,
      room: message.room,
      createdAt: new Date(message.createdAt).toISOString(),
      fileName: message.fileName ?? null,
      fileUrl: message.fileUrl ?? null,
      fileMimeType: message.fileMimeType ?? null
    };
  }
}
