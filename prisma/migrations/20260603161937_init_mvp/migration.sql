CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- CreateEnum
CREATE TYPE "WorkspaceType" AS ENUM ('personal', 'institution');

-- CreateEnum
CREATE TYPE "WorkspaceRole" AS ENUM ('owner', 'admin', 'teacher', 'student');

-- CreateEnum
CREATE TYPE "CourseRole" AS ENUM ('teacher', 'student');

-- CreateEnum
CREATE TYPE "MapPermission" AS ENUM ('owner', 'editor', 'viewer');

-- CreateEnum
CREATE TYPE "MapStatus" AS ENUM ('active', 'archived');

-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('scheduled', 'active', 'ended', 'cancelled');

-- CreateEnum
CREATE TYPE "InviteStatus" AS ENUM ('active', 'revoked', 'consumed', 'expired');

-- CreateEnum
CREATE TYPE "AiRequestType" AS ENUM ('suggest_nodes', 'ask_question', 'summarize_map');

-- CreateEnum
CREATE TYPE "AiRequestStatus" AS ENUM ('pending', 'succeeded', 'failed');

-- CreateEnum
CREATE TYPE "AiSuggestionDecision" AS ENUM ('pending', 'accepted', 'rejected');

-- CreateEnum
CREATE TYPE "SnapshotReason" AS ENUM ('initial', 'manual', 'session_end', 'auto_checkpoint', 'migration', 'restore');

-- CreateEnum
CREATE TYPE "AuditActorType" AS ENUM ('user', 'system', 'ai');

-- CreateTable
CREATE TABLE "profiles" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "avatar_url" TEXT,
    "locale" TEXT NOT NULL DEFAULT 'es-PE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspaces" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "type" "WorkspaceType" NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "workspaces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspace_memberships" (
    "workspace_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "WorkspaceRole" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workspace_memberships_pkey" PRIMARY KEY ("workspace_id","user_id")
);

-- CreateTable
CREATE TABLE "courses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "created_by" UUID NOT NULL,
    "archived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_memberships" (
    "course_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "CourseRole" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_memberships_pkey" PRIMARY KEY ("course_id","user_id")
);

-- CreateTable
CREATE TABLE "mind_maps" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "course_id" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "owner_id" UUID NOT NULL,
    "liveblocks_room_id" TEXT NOT NULL,
    "canvas_schema_version" INTEGER NOT NULL DEFAULT 1,
    "status" "MapStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "archived_at" TIMESTAMPTZ(6),

    CONSTRAINT "mind_maps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mind_map_members" (
    "map_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "permission" "MapPermission" NOT NULL,
    "granted_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "mind_map_members_pkey" PRIMARY KEY ("map_id","user_id")
);

-- CreateTable
CREATE TABLE "collaboration_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "map_id" UUID NOT NULL,
    "title" TEXT,
    "status" "SessionStatus" NOT NULL DEFAULT 'scheduled',
    "join_code_hash" TEXT,
    "starts_at" TIMESTAMPTZ(6),
    "ends_at" TIMESTAMPTZ(6),
    "max_participants" INTEGER NOT NULL DEFAULT 15,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "collaboration_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "map_invites" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "map_id" UUID NOT NULL,
    "session_id" UUID,
    "token_hash" TEXT NOT NULL,
    "permission" "MapPermission" NOT NULL DEFAULT 'editor',
    "status" "InviteStatus" NOT NULL DEFAULT 'active',
    "expires_at" TIMESTAMPTZ(6),
    "max_uses" INTEGER,
    "use_count" INTEGER NOT NULL DEFAULT 0,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "map_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "map_snapshots" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "map_id" UUID NOT NULL,
    "schema_version" INTEGER NOT NULL,
    "reason" "SnapshotReason" NOT NULL,
    "canvas_state" JSONB NOT NULL,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "map_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_conversations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "map_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "title" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "conversation_id" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "selected_node_id" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "map_id" UUID,
    "user_id" UUID NOT NULL,
    "request_type" "AiRequestType" NOT NULL,
    "status" "AiRequestStatus" NOT NULL DEFAULT 'pending',
    "provider" TEXT NOT NULL DEFAULT 'openai',
    "model" TEXT NOT NULL,
    "input_tokens" INTEGER,
    "output_tokens" INTEGER,
    "latency_ms" INTEGER,
    "estimated_cost" DECIMAL(12,6),
    "error_code" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),

    CONSTRAINT "ai_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_suggestions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "map_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "parent_node_id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "reason" TEXT,
    "decision" "AiSuggestionDecision" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMPTZ(6),

    CONSTRAINT "ai_suggestions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "event" TEXT NOT NULL,
    "actor_id" UUID,
    "actor_type" "AuditActorType" NOT NULL DEFAULT 'user',
    "workspace_id" UUID,
    "map_id" UUID,
    "entity_type" TEXT,
    "entity_id" UUID,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "workspaces_slug_key" ON "workspaces"("slug");

-- CreateIndex
CREATE INDEX "workspace_memberships_user_id_idx" ON "workspace_memberships"("user_id");

-- CreateIndex
CREATE INDEX "courses_workspace_id_idx" ON "courses"("workspace_id");

-- CreateIndex
CREATE INDEX "course_memberships_user_id_idx" ON "course_memberships"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "mind_maps_liveblocks_room_id_key" ON "mind_maps"("liveblocks_room_id");

-- CreateIndex
CREATE INDEX "mind_maps_workspace_id_idx" ON "mind_maps"("workspace_id");

-- CreateIndex
CREATE INDEX "mind_maps_course_id_idx" ON "mind_maps"("course_id");

-- CreateIndex
CREATE INDEX "mind_maps_owner_id_idx" ON "mind_maps"("owner_id");

-- CreateIndex
CREATE INDEX "mind_map_members_user_id_idx" ON "mind_map_members"("user_id");

-- CreateIndex
CREATE INDEX "collaboration_sessions_map_id_idx" ON "collaboration_sessions"("map_id");

-- CreateIndex
CREATE INDEX "collaboration_sessions_status_idx" ON "collaboration_sessions"("status");

-- CreateIndex
CREATE UNIQUE INDEX "map_invites_token_hash_key" ON "map_invites"("token_hash");

-- CreateIndex
CREATE INDEX "map_invites_map_id_idx" ON "map_invites"("map_id");

-- CreateIndex
CREATE INDEX "map_invites_session_id_idx" ON "map_invites"("session_id");

-- CreateIndex
CREATE INDEX "map_snapshots_map_id_created_at_idx" ON "map_snapshots"("map_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_conversations_map_id_user_id_idx" ON "ai_conversations"("map_id", "user_id");

-- CreateIndex
CREATE INDEX "ai_messages_conversation_id_created_at_idx" ON "ai_messages"("conversation_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_requests_workspace_id_created_at_idx" ON "ai_requests"("workspace_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_requests_map_id_idx" ON "ai_requests"("map_id");

-- CreateIndex
CREATE INDEX "ai_requests_user_id_created_at_idx" ON "ai_requests"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_suggestions_map_id_user_id_idx" ON "ai_suggestions"("map_id", "user_id");

-- CreateIndex
CREATE INDEX "audit_events_workspace_id_created_at_idx" ON "audit_events"("workspace_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_events_map_id_created_at_idx" ON "audit_events"("map_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_events_actor_id_created_at_idx" ON "audit_events"("actor_id", "created_at");

-- AddForeignKey
ALTER TABLE "workspace_memberships" ADD CONSTRAINT "workspace_memberships_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_memberships" ADD CONSTRAINT "workspace_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_memberships" ADD CONSTRAINT "course_memberships_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_memberships" ADD CONSTRAINT "course_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mind_maps" ADD CONSTRAINT "mind_maps_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mind_maps" ADD CONSTRAINT "mind_maps_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mind_maps" ADD CONSTRAINT "mind_maps_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mind_map_members" ADD CONSTRAINT "mind_map_members_map_id_fkey" FOREIGN KEY ("map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mind_map_members" ADD CONSTRAINT "mind_map_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collaboration_sessions" ADD CONSTRAINT "collaboration_sessions_map_id_fkey" FOREIGN KEY ("map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "map_invites" ADD CONSTRAINT "map_invites_map_id_fkey" FOREIGN KEY ("map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "map_invites" ADD CONSTRAINT "map_invites_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "collaboration_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "map_snapshots" ADD CONSTRAINT "map_snapshots_map_id_fkey" FOREIGN KEY ("map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_conversations" ADD CONSTRAINT "ai_conversations_map_id_fkey" FOREIGN KEY ("map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_messages" ADD CONSTRAINT "ai_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "ai_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_requests" ADD CONSTRAINT "ai_requests_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_requests" ADD CONSTRAINT "ai_requests_map_id_fkey" FOREIGN KEY ("map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_suggestions" ADD CONSTRAINT "ai_suggestions_map_id_fkey" FOREIGN KEY ("map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;
