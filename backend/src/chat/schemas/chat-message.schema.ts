import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ChatMessageDocument = HydratedDocument<ChatMessage>;

@Schema({ timestamps: { createdAt: true, updatedAt: false }, versionKey: false })
export class ChatMessage {
  @Prop({ required: true, trim: true })
  socketId!: string;

  @Prop({ required: true, trim: true, maxlength: 32 })
  username!: string;

  @Prop({ required: true, trim: true, maxlength: 40 })
  room!: string;

  @Prop({ required: true, trim: true, maxlength: 500 })
  text!: string;

  @Prop({ type: String, trim: true, maxlength: 255, default: null })
  fileName!: string | null;

  @Prop({ type: String, trim: true, maxlength: 500, default: null })
  fileUrl!: string | null;

  @Prop({ type: String, trim: true, maxlength: 120, default: null })
  fileMimeType!: string | null;

  createdAt!: Date;
}

export const ChatMessageSchema = SchemaFactory.createForClass(ChatMessage);
