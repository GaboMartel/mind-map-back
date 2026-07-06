import { Injectable } from '@nestjs/common';
import { DomainError } from '../../../../common/errors/domain-error';
import { AuditService } from '../../../audit/application/services/audit.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { AccessControlService } from '../../../../common/access/access-control.service';

@Injectable()
export class CoursesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: AccessControlService,
  ) {}

  async listWorkspaceCourses(userId: string, workspaceId: string) {
    await this.access.workspaceRole(userId, workspaceId);
    return this.prisma.client.course.findMany({
      where: { workspaceId, archivedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createCourse(
    userId: string,
    workspaceId: string,
    input: { name: string; description?: string },
  ) {
    await this.access.requireWorkspaceRole(userId, workspaceId, [
      'owner',
      'admin',
      'teacher',
    ]);
    const course = await this.prisma.client.course.create({
      data: {
        workspaceId,
        name: input.name,
        description: input.description,
        createdBy: userId,
        memberships: { create: { userId, role: 'teacher' } },
      },
    });

    await this.audit.record({
      event: 'course.created',
      actorId: userId,
      workspaceId,
      entityType: 'course',
      entityId: course.id,
    });

    return course;
  }

  async getCourse(userId: string, courseId: string) {
    const course = await this.prisma.client.course.findUnique({
      where: { id: courseId },
      include: { memberships: { include: { user: true } }, workspace: true },
    });
    if (!course)
      throw new DomainError('COURSE_NOT_FOUND', 'Curso no encontrado.', 404);
    await this.access.workspaceRole(userId, course.workspaceId);
    return course;
  }

  async updateCourse(
    userId: string,
    courseId: string,
    input: { name?: string; description?: string },
  ) {
    const course = await this.getCourse(userId, courseId);
    await this.access.requireWorkspaceRole(userId, course.workspaceId, [
      'owner',
      'admin',
      'teacher',
    ]);
    return this.prisma.client.course.update({
      where: { id: courseId },
      data: input,
    });
  }

  async listMembers(userId: string, courseId: string) {
    await this.getCourse(userId, courseId);
    return this.prisma.client.courseMembership.findMany({
      where: { courseId },
      include: { user: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  async upsertMember(
    actorId: string,
    courseId: string,
    userId: string,
    role: 'teacher' | 'student',
  ) {
    const course = await this.getCourse(actorId, courseId);
    await this.access.requireWorkspaceRole(actorId, course.workspaceId, [
      'owner',
      'admin',
      'teacher',
    ]);
    return this.prisma.client.courseMembership.upsert({
      where: { courseId_userId: { courseId, userId } },
      update: { role },
      create: { courseId, userId, role },
    });
  }

  async removeMember(actorId: string, courseId: string, userId: string) {
    const course = await this.getCourse(actorId, courseId);
    await this.access.requireWorkspaceRole(actorId, course.workspaceId, [
      'owner',
      'admin',
      'teacher',
    ]);
    await this.prisma.client.courseMembership.delete({
      where: { courseId_userId: { courseId, userId } },
    });
    return { removed: true };
  }

  async listMaps(userId: string, courseId: string) {
    await this.getCourse(userId, courseId);
    return this.prisma.client.mindMap.findMany({
      where: { courseId, status: 'active' },
      orderBy: { createdAt: 'desc' },
    });
  }

  async archiveCourse(userId: string, workspaceId: string, courseId: string) {
    const course = await this.prisma.client.course.findUnique({
      where: { id: courseId },
      include: {
        workspace: true,
      },
    });

    if (!course || course.workspaceId !== workspaceId) {
      throw new DomainError('COURSE_NOT_FOUND', 'Curso no encontrado.', 404);
    }

    if (course.createdBy !== userId && course.workspace.createdBy !== userId) {
      throw new DomainError(
        'COURSE_FORBIDDEN',
        'No tienes permisos para archivar este curso.',
        403,
      );
    }

    const archived = await this.prisma.client.course.update({
      where: { id: courseId },
      data: { archivedAt: new Date() },
    });

    await this.audit.record({
      event: 'course.archived',
      actorId: userId,
      workspaceId,
      entityType: 'course',
      entityId: courseId,
    });

    return archived;
  }
}
