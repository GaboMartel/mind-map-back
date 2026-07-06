ALTER TABLE "mind_maps"
ADD COLUMN "editing_locked" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "session_participants" (
  "session_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "joined_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_active_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "session_participants_pkey" PRIMARY KEY ("session_id", "user_id"),
  CONSTRAINT "session_participants_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "collaboration_sessions"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "session_participants_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "profiles"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "session_participants_user_id_idx"
ON "session_participants"("user_id");

ALTER TABLE "ai_suggestions"
ADD COLUMN "ai_request_id" UUID;

ALTER TABLE "ai_suggestions"
ADD CONSTRAINT "ai_suggestions_ai_request_id_fkey"
FOREIGN KEY ("ai_request_id") REFERENCES "ai_requests"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "ai_suggestions_ai_request_id_idx"
ON "ai_suggestions"("ai_request_id");

ALTER TABLE "profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "workspaces" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "workspace_memberships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "courses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "course_memberships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "mind_maps" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "mind_map_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "collaboration_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "session_participants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "map_invites" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "map_snapshots" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_conversations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_messages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_suggestions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_events" ENABLE ROW LEVEL SECURITY;
