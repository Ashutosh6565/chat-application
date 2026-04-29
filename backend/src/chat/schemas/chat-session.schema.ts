import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
// import { SessionEventType } from '../chat.types';

import type { SessionEventType } from '../chat.types';


export type ChatSessionDocument = HydratedDocument<ChatSession>;

@Schema({ timestamps: { createdAt: true, updatedAt: false }, versionKey: false })
export class ChatSession {
  @Prop({ required: true, trim: true })
  socketId!: string;

  @Prop({ required: true, trim: true, maxlength: 32 })
  username!: string;

  @Prop({ required: true, trim: true, maxlength: 40 })
  room!: string;

  @Prop({
    required: true,
    enum: ['joined', 'left', 'switched']
  })
  eventType!: SessionEventType;

  createdAt!: Date;
}

export const ChatSessionSchema = SchemaFactory.createForClass(ChatSession);
