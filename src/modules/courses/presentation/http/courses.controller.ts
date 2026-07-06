import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../../../common/auth/current-user.decorator';
import type { AuthenticatedUser } from '../../../../common/auth/authenticated-user.interface';
import { SupabaseJwtGuard } from '../../../../common/auth/supabase-jwt.guard';
import { CoursesService } from '../../application/services/courses.service';
import {
  CourseMemberDto,
  CreateCourseDto,
  UpdateCourseDto,
  UpdateCourseMemberDto,
} from '../../../../common/dto/api-inputs.dto';

@UseGuards(SupabaseJwtGuard)
@Controller()
export class CoursesController {
  constructor(private readonly courses: CoursesService) {}

  @Get('workspaces/:workspaceId/courses')
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.courses.listWorkspaceCourses(user.id, workspaceId);
  }

  @Post('workspaces/:workspaceId/courses')
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
    @Body() body: CreateCourseDto,
  ) {
    return this.courses.createCourse(user.id, workspaceId, body);
  }

  @Get('courses/:courseId')
  get(@CurrentUser() user: AuthenticatedUser, @Param('courseId') id: string) {
    return this.courses.getCourse(user.id, id);
  }

  @Patch('courses/:courseId')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('courseId') id: string,
    @Body() body: UpdateCourseDto,
  ) {
    return this.courses.updateCourse(user.id, id, body);
  }

  @Get('courses/:courseId/members')
  members(
    @CurrentUser() user: AuthenticatedUser,
    @Param('courseId') id: string,
  ) {
    return this.courses.listMembers(user.id, id);
  }

  @Post('courses/:courseId/members')
  addMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('courseId') id: string,
    @Body() body: CourseMemberDto,
  ) {
    return this.courses.upsertMember(user.id, id, body.userId, body.role);
  }

  @Patch('courses/:courseId/members/:userId')
  updateMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('courseId') id: string,
    @Param('userId') target: string,
    @Body() body: UpdateCourseMemberDto,
  ) {
    return this.courses.upsertMember(user.id, id, target, body.role);
  }

  @Delete('courses/:courseId/members/:userId')
  removeMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('courseId') id: string,
    @Param('userId') target: string,
  ) {
    return this.courses.removeMember(user.id, id, target);
  }

  @Get('courses/:courseId/maps')
  maps(@CurrentUser() user: AuthenticatedUser, @Param('courseId') id: string) {
    return this.courses.listMaps(user.id, id);
  }

  @Delete('workspaces/:workspaceId/courses/:courseId')
  archive(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId') workspaceId: string,
    @Param('courseId') courseId: string,
  ) {
    return this.courses.archiveCourse(user.id, workspaceId, courseId);
  }
}
