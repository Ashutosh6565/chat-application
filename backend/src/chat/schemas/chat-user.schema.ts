import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ChatUserDocument = HydratedDocument<ChatUser>;

@Schema({ timestamps: true, versionKey: false })
export class ChatUser {
  @Prop({ required: true, unique: true, trim: true })
  socketId!: string;

  @Prop({ required: true, trim: true, maxlength: 32, default: 'Anonymous' })
  username!: string;

  @Prop({ required: true, trim: true, maxlength: 40, default: 'general' })
  currentRoom!: string;

  @Prop({ required: true, default: false })
  isOnline!: boolean;

  @Prop({ default: Date.now })
  lastSeenAt!: Date;
}

export const ChatUserSchema = SchemaFactory.createForClass(ChatUser);
