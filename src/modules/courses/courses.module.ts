import { Module } from '@nestjs/common';
import { CoursesService } from './application/services/courses.service';
import { CoursesController } from './presentation/http/courses.controller';

@Module({
  controllers: [CoursesController],
  providers: [CoursesService],
  exports: [CoursesService],
})
export class CoursesModule {}
