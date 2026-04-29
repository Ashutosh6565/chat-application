// import { Module } from '@nestjs/common';
// import { ChatService } from './chat.service';
// import { ChatGateway } from './chat.gateway';

// @Module({
//   providers: [ChatGateway, ChatService],
// })
// export class ChatModule {}


import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ChatController } from './chat.controller';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';
import { ChatMessage, ChatMessageSchema } from './schemas/chat-message.schema';
import { ChatSession, ChatSessionSchema } from './schemas/chat-session.schema';
import { ChatUser, ChatUserSchema } from './schemas/chat-user.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ChatUser.name, schema: ChatUserSchema },
      { name: ChatMessage.name, schema: ChatMessageSchema },
      { name: ChatSession.name, schema: ChatSessionSchema }
    ])
  ],
  controllers: [ChatController],
  providers: [ChatGateway, ChatService],
  exports: [ChatService]
})
export class ChatModule {}
