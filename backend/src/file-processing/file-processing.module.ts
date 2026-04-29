import { Module } from '@nestjs/common';
import { ChatModule } from '../chat/chat.module';
import { FileProcessingController } from './file-processing.controller';
import { FileProcessingService } from './file-processing.service';
import { FileProcessingWorker } from './file-processing.worker';

@Module({
  imports: [ChatModule],
  controllers: [FileProcessingController],
  providers: [FileProcessingService, FileProcessingWorker],
  exports: [FileProcessingService]
})
export class FileProcessingModule {}
