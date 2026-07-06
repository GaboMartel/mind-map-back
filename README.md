## MindMap Live Backend

API NestJS modular para el MVP de MindMap Live, basada en `02_BACKEND_ARCHITECTURE_MINDMAP_LIVE.md`.

La primera base incluye:

- Modulos Nest: identity, workspaces, courses, maps, sessions, collaboration, ai, snapshots, audit y health.
- Prefijo `/v1`, CORS configurable y correlation ID por request.
- Guard Supabase JWT con verificacion RS256 por JWKS cuando `SUPABASE_JWKS_URL` esta configurado.
- Filtro de errores con codigos de dominio y `correlationId`.
- Prisma schema del modelo MVP: workspaces, cursos, mapas, miembros, sesiones, invitaciones, snapshots, IA y auditoria.
- Adaptadores desacoplados para Liveblocks/OpenAI listos para reemplazar el modo simulado por SDKs reales.

## Setup

```bash
npm install
cp .env.example .env
npm run prisma:generate
```

## Run

```bash
npm run start:dev
```

La API arranca por defecto en `http://localhost:4000/v1`.

Swagger esta disponible en `http://localhost:4000/docs`.

## Endpoints backend implementados

- `GET /v1/health`
- `GET /v1/health/live`
- `GET /v1/health/ready`
- `GET /v1/me`
- `PATCH /v1/me`
- `GET /v1/workspaces`
- `POST /v1/workspaces`
- `GET|PATCH /v1/workspaces/:workspaceId`
- `GET|POST /v1/workspaces/:workspaceId/members`
- `PATCH|DELETE /v1/workspaces/:workspaceId/members/:userId`
- `GET /v1/workspaces/:workspaceId/courses`
- `POST /v1/workspaces/:workspaceId/courses`
- `GET|PATCH /v1/courses/:courseId`
- `GET|POST /v1/courses/:courseId/members`
- `PATCH|DELETE /v1/courses/:courseId/members/:userId`
- `GET /v1/courses/:courseId/maps`
- `GET /v1/maps`
- `POST /v1/maps`
- `GET|PATCH /v1/maps/:mapId`
- `DELETE /v1/maps/:mapId`
- `GET|POST /v1/maps/:mapId/members`
- `PATCH|DELETE /v1/maps/:mapId/members/:userId`
- `POST /v1/maps/:mapId/collaboration-token`
- `GET|POST /v1/maps/:mapId/sessions`
- `POST /v1/sessions/:sessionId/start`
- `POST /v1/sessions/:sessionId/end`
- `POST /v1/sessions/join-by-code`
- `POST /v1/sessions/:sessionId/heartbeat`
- `GET /v1/sessions/:sessionId/metrics`
- `POST /v1/maps/:mapId/invites`
- `POST /v1/invites/:token/resolve`
- `POST /v1/invites/:token/accept`
- `DELETE /v1/invites/:inviteId`
- `GET /v1/maps/:mapId/snapshots`
- `POST /v1/maps/:mapId/snapshots`
- `GET /v1/maps/:mapId/snapshots/:snapshotId`
- `POST /v1/maps/:mapId/snapshots/:snapshotId/restore`
- `POST /v1/maps/:mapId/ai/suggestions`
- `POST /v1/maps/:mapId/ai/suggestions/:suggestionId/decision`
- `POST /v1/maps/:mapId/ai/questions`
- `POST /v1/maps/:mapId/ai/summary`
- `GET /v1/maps/:mapId/ai/conversations`
- `GET /v1/maps/:mapId/ai/conversations/:conversationId`

Las operaciones aplican permisos heredados de workspace/curso y permisos explicitos
del mapa. El owner puede bloquear temporalmente la edicion; en ese estado los
tokens de colaboradores se emiten en modo lectura.

## Validation

```bash
npm run typecheck
npm test
npm run test:e2e
```

## Notes

- Solo con `NODE_ENV=development`, y sin JWKS/secret configurado, el guard permite
  tokens de desarrollo decodificando el payload. En cualquier otro entorno rechaza
  la autenticacion hasta configurar `SUPABASE_JWKS_URL` o `SUPABASE_JWT_SECRET`.
- Con `LIVEBLOCKS_SECRET_KEY`, collaboration crea rooms privadas reales en Liveblocks y emite access tokens reales.
- Sin `LIVEBLOCKS_SECRET_KEY`, collaboration usa tokens simulados de desarrollo.
- Sin `OPENAI_API_KEY`, IA devuelve respuestas simuladas. La capa ya esta aislada para conectar Responses API.
