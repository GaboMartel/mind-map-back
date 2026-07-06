import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class UpdateProfileDto {
  @IsOptional() @IsString() @Length(2, 100) displayName?: string;
  @IsOptional() @IsString() @MaxLength(500) avatarUrl?: string;
  @IsOptional() @IsString() @Length(2, 10) locale?: string;
}

export class CreateWorkspaceDto {
  @IsString() @Length(2, 120) name!: string;
  @IsString() @Length(3, 80) slug!: string;
  @IsOptional() @IsIn(['personal', 'institution']) type?:
    | 'personal'
    | 'institution';
}

export class UpdateWorkspaceDto {
  @IsOptional() @IsString() @Length(2, 120) name?: string;
  @IsOptional() @IsString() @Length(3, 80) slug?: string;
}

export class WorkspaceMemberDto {
  @IsUUID() userId!: string;
  @IsIn(['owner', 'admin', 'teacher', 'student'])
  role!: 'owner' | 'admin' | 'teacher' | 'student';
}

export class UpdateWorkspaceMemberDto {
  @IsIn(['owner', 'admin', 'teacher', 'student'])
  role!: 'owner' | 'admin' | 'teacher' | 'student';
}

export class CreateCourseDto {
  @IsString() @Length(2, 160) name!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
}

export class UpdateCourseDto {
  @IsOptional() @IsString() @Length(2, 160) name?: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
}

export class CourseMemberDto {
  @IsUUID() userId!: string;
  @IsIn(['teacher', 'student']) role!: 'teacher' | 'student';
}

export class UpdateCourseMemberDto {
  @IsIn(['teacher', 'student']) role!: 'teacher' | 'student';
}

export class CreateMapDto {
  @IsUUID() workspaceId!: string;
  @IsOptional() @IsUUID() courseId?: string;
  @IsString() @Length(1, 160) title!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
}

export class UpdateMapDto {
  @IsOptional() @IsString() @Length(1, 160) title?: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsBoolean() editingLocked?: boolean;
}

export class MapMemberDto {
  @IsUUID() userId!: string;
  @IsIn(['editor', 'viewer']) permission!: 'editor' | 'viewer';
}

export class UpdateMapMemberDto {
  @IsIn(['editor', 'viewer']) permission!: 'editor' | 'viewer';
}

export class CreateSessionDto {
  @IsOptional() @IsString() @MaxLength(160) title?: string;
  @IsOptional() @IsDateString() startsAt?: string;
  @IsOptional() @IsDateString() endsAt?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  maxParticipants?: number;
}

export class CreateInviteDto {
  @IsOptional() @IsUUID() sessionId?: string;
  @IsOptional() @IsIn(['editor', 'viewer']) permission?: 'editor' | 'viewer';
  @IsOptional() @IsDateString() expiresAt?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  maxUses?: number;
  @IsOptional() @IsString() @Length(4, 12) joinCode?: string;
}

export class JoinByCodeDto {
  @IsString() @Length(4, 12) code!: string;
}

export class EndSessionDto {
  @IsOptional() @IsObject() canvasState?: Record<string, unknown>;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) schemaVersion?: number;
}

export class CreateSnapshotDto {
  @IsOptional()
  @IsIn(['manual', 'session_end', 'auto_checkpoint', 'migration', 'restore'])
  reason?:
    | 'manual'
    | 'session_end'
    | 'auto_checkpoint'
    | 'migration'
    | 'restore';
  @IsObject() canvasState!: Record<string, unknown>;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) schemaVersion?: number;
}

export class SuggestNodesDto {
  @IsOptional() @IsString() @MaxLength(200) selectedNodeId?: string;
  @IsOptional() @IsString() @MaxLength(1000) prompt?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  maxSuggestions?: number;
  @IsOptional() @IsString() @MaxLength(160) rootTopic?: string;
}

export class SuggestionDecisionDto {
  @IsIn(['accepted', 'rejected']) decision!: 'accepted' | 'rejected';
}

export class AskQuestionDto {
  @IsString() @IsNotEmpty() @MaxLength(2000) question!: string;
  @IsOptional() @IsString() @MaxLength(160) rootTopic?: string;
}

export class SummarizeMapDto {
  @IsOptional() @IsString() @MaxLength(160) rootTopic?: string;
  @IsArray() nodes!: Array<Record<string, unknown>>;
  @IsOptional() @IsArray() edges?: Array<Record<string, unknown>>;
}
