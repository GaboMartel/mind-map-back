# MindMap Live — Especificación de Arquitectura Backend

**Documento:** `02_BACKEND_ARCHITECTURE.md`  
**Versión:** 1.0  
**Fecha:** 2026-06-03  
**Estado:** Especificación base para construcción del MVP  
**Producto:** MindMap Live  
**Audiencia:** Backend developers, arquitectos, DevOps, QA, especialista IA y Product Owner.

---

## 1. Propósito del documento

Este documento define la arquitectura backend de **MindMap Live**, una plataforma SaaS educativa de mapas mentales colaborativos con IA.

El backend debe cubrir:

- Autenticación y autorización.
- Espacios institucionales o personales.
- Cursos y membresías.
- Mapas mentales y permisos.
- Sesiones compartidas mediante enlace o código.
- Aprovisionamiento seguro de rooms Liveblocks.
- Tokens temporales de acceso a colaboración.
- Sugerencias de nodos mediante IA.
- Preguntas y respuestas transmitidas progresivamente.
- Snapshots de recuperación.
- Auditoría y telemetría.
- Preparación para módulos futuros como materiales de curso y RAG.

La solución inicial será un **monolito modular** implementado con NestJS. No se implementarán microservicios desde el primer día. Sin embargo, los módulos deben diseñarse con límites claros, contratos internos y dependencias controladas para que puedan extraerse posteriormente sin rehacer todo el sistema.

---

## 2. Revisión crítica del modelo de datos inicial

La base de datos preliminar incluía:

```text
profiles
institutions
courses
mind_maps
mind_map_members
ai_requests
```

Ese diseño era útil como boceto, pero **no era suficiente para construir un MVP sólido**. Faltaban:

- Membresías por espacio institucional.
- Matrículas y roles por curso.
- Un concepto general de workspace que permita piloto institucional o uso personal.
- Invitaciones y sesiones compartidas por enlace o código.
- Separación entre conversación IA y métricas de consumo.
- Registro de sugerencias aceptadas o rechazadas.
- Snapshots de recuperación.
- Auditoría.
- Preparación para RAG futuro sin contaminar el MVP.
- Convención explícita para la relación entre mapa y room Liveblocks.

La versión corregida se detalla en este documento.

---

## 3. Decisión arquitectónica

### 3.1 Stack recomendado

| Capa | Tecnología | Responsabilidad |
|---|---|---|
| API | NestJS + TypeScript | Monolito modular, REST, SSE, guards, DTOs y servicios. |
| Runtime | Node.js LTS | Ejecución backend. |
| Base de datos | Supabase Postgres | Datos relacionales y JSONB para snapshots. |
| ORM | Prisma ORM | Acceso tipado, migraciones y consistencia del esquema. |
| Auth | Supabase Auth | Identidad, sesiones y JWT. |
| Storage | Supabase Storage | Archivos del curso en fase posterior. |
| Tiempo real | Liveblocks | Rooms, Storage, Presence y sincronización colaborativa. |
| IA | OpenAI Responses API | Sugerencias estructuradas y preguntas. |
| Validación | Zod compartido + class-validator en borde NestJS | Contratos y validación de DTOs. |
| Streaming | SSE | Transmisión progresiva de respuestas IA. |
| Documentación API | OpenAPI / Swagger | Contratos consultables. |
| Pruebas | Jest o Vitest + Supertest | Unitarias, integración y API. |
| Observabilidad | Logging estructurado + correlation ID + Sentry opcional | Diagnóstico y monitoreo. |
| Monorepo | pnpm workspaces + Turborepo | Contratos compartidos con frontend. |

### 3.2 Motivo para separar el backend de Next.js

Para un prototipo mínimo podrían utilizarse Route Handlers de Next.js. Sin embargo, MindMap Live tendrá dominios diferenciados: cursos, mapas, permisos, colaboración, sesiones, IA, auditoría y posteriormente documentos. Un backend NestJS separado ofrece:

- Módulos explícitos.
- Inyección de dependencias.
- Guards y autorización centralizada.
- Contratos API estables.
- Despliegue independiente.
- Escalamiento independiente.
- Extracción futura de microservicios más sencilla.

El backend seguirá siendo sencillo: un único proceso desplegable durante el MVP.

---

## 4. Principios de arquitectura

### 4.1 Monolito modular primero

```mermaid
flowchart TB
    API[NestJS API]
    API --> Identity[Identity Module]
    API --> Workspace[Workspace Module]
    API --> Course[Course Module]
    API --> Maps[Maps Module]
    API --> Sessions[Sessions Module]
    API --> Collaboration[Collaboration Module]
    API --> AI[AI Module]
    API --> Snapshot[Snapshot Module]
    API --> Audit[Audit Module]
    API --> Files[Files Module - Phase 2]
    API --> RAG[RAG Module - Phase 2]
```

### 4.2 Reglas de límites

1. Cada módulo representa una capacidad del negocio.
2. Cada módulo expone una interfaz pública.
3. Ningún módulo debe importar repositorios internos de otro módulo.
4. La comunicación entre módulos será mediante:
   - Servicios públicos.
   - Eventos internos.
   - Contratos tipados.
5. Las entidades del dominio no deben depender de NestJS.
6. Los adaptadores externos deben quedar detrás de interfaces:
   - Liveblocks.
   - OpenAI.
   - Supabase Storage.
   - Supabase Auth.
7. Las claves secretas permanecen en backend.
8. El MVP no utilizará una cola externa salvo que exista una necesidad demostrada.
9. Las operaciones de IA deben mantenerse desacopladas para extraerlas posteriormente.

### 4.3 Capas por módulo

```text
modules/maps/
├─ domain/
│  ├─ entities/
│  ├─ value-objects/
│  ├─ events/
│  └─ repositories/
├─ application/
│  ├─ commands/
│  ├─ queries/
│  ├─ dto/
│  └─ services/
├─ infrastructure/
│  ├─ prisma/
│  └─ mappers/
├─ presentation/
│  └─ http/
└─ maps.module.ts
```

No es obligatorio convertir cada endpoint en CQRS formal durante el MVP. Sí es obligatorio mantener separación entre dominio, aplicación, infraestructura y presentación.

---

## 5. Vista general del sistema

```mermaid
flowchart LR
    WEB[Next.js Frontend] -->|REST + SSE| API[NestJS Modular API]
    WEB -->|JWT session| AUTH[Supabase Auth]
    WEB -->|Realtime connection| LB[Liveblocks]
    API -->|SQL| PG[(Supabase Postgres)]
    API -->|Room management + ID token| LB
    API -->|Responses API| OAI[OpenAI]
    API -->|Signed URLs - Phase 2| ST[Supabase Storage]
```

### 5.1 Fuentes de verdad

| Dato | Fuente de verdad |
|---|---|
| Identidad y sesión | Supabase Auth |
| Perfil, workspace, cursos y permisos | Supabase Postgres |
| Estado vivo del canvas | Liveblocks Storage |
| Presencia y cursores | Liveblocks Presence |
| Snapshot de recuperación | Supabase Postgres JSONB |
| Conversaciones y métricas IA | Supabase Postgres |
| Archivos del curso | Supabase Storage, fase posterior |
| Embeddings | Supabase Postgres con pgvector, fase posterior |

### 5.2 Regla crítica: evitar doble escritura

No persistir cada movimiento de nodo en Liveblocks y Postgres al mismo tiempo. Eso crea inconsistencias, carga innecesaria y problemas de concurrencia.

La estrategia será:

- Liveblocks Storage para el canvas activo.
- Postgres para metadatos.
- Snapshots controlados para recuperación.
- Eventos de auditoría resumidos, no un log de píxeles.

---

## 6. Organización del repositorio

```text
mindmap-live/
├─ apps/
│  ├─ web/
│  └─ api/
│     ├─ src/
│     │  ├─ main.ts
│     │  ├─ app.module.ts
│     │  ├─ config/
│     │  ├─ common/
│     │  │  ├─ auth/
│     │  │  ├─ decorators/
│     │  │  ├─ errors/
│     │  │  ├─ filters/
│     │  │  ├─ guards/
│     │  │  ├─ interceptors/
│     │  │  ├─ logger/
│     │  │  └─ validation/
│     │  ├─ modules/
│     │  │  ├─ identity/
│     │  │  ├─ workspaces/
│     │  │  ├─ courses/
│     │  │  ├─ maps/
│     │  │  ├─ sessions/
│     │  │  ├─ collaboration/
│     │  │  ├─ ai/
│     │  │  ├─ snapshots/
│     │  │  ├─ audit/
│     │  │  ├─ files/          # Phase 2
│     │  │  └─ rag/            # Phase 2
│     │  └─ prisma/
│     ├─ prisma/
│     │  ├─ schema.prisma
│     │  ├─ migrations/
│     │  └─ seed.ts
│     └─ test/
├─ packages/
│  ├─ contracts/
│  ├─ ui/
│  ├─ eslint-config/
│  └─ tsconfig/
└─ infrastructure/
```

---

## 7. Módulos backend

### 7.1 `identity`

Responsabilidades:

- Validar JWT de Supabase.
- Resolver usuario actual.
- Crear perfil local si corresponde.
- Exponer `GET /v1/me`.
- Proveer contexto del usuario a otros módulos.

No debe:

- Implementar contraseñas propias.
- Guardar tokens de sesión en base de datos sin necesidad.
- Reemplazar Supabase Auth.

### 7.2 `workspaces`

Responsabilidades:

- Crear workspace personal o institucional.
- Gestionar membresías.
- Gestionar roles `owner`, `admin`, `teacher`, `student`.
- Proveer límites de tenant.

### 7.3 `courses`

Responsabilidades:

- Crear cursos.
- Asignar docentes y estudiantes.
- Consultar mapas de un curso.
- Autorizar acceso heredado a mapas.

### 7.4 `maps`

Responsabilidades:

- Crear mapa.
- Asignar owner.
- Crear room Liveblocks mediante colaboración.
- Guardar metadatos.
- Gestionar permisos explícitos.
- Actualizar título y estado.
- Archivar mapa.

### 7.5 `sessions`

Responsabilidades:

- Crear una sesión colaborativa.
- Generar código o token.
- Resolver invitaciones.
- Controlar expiración.
- Registrar inicio y cierre.
- Facilitar ingreso autorizado.

### 7.6 `collaboration`

Responsabilidades:

- Encapsular `@liveblocks/node`.
- Crear rooms privadas.
- Actualizar permisos.
- Emitir ID tokens temporales.
- Consultar storage para snapshots o contexto IA.
- Eliminar rooms si un mapa se elimina definitivamente.

### 7.7 `ai`

Responsabilidades:

- Construir prompts.
- Sanitizar contexto.
- Solicitar salidas estructuradas.
- Registrar consumo.
- Devolver sugerencias.
- Transmitir respuestas de preguntas.
- Aplicar límites por usuario, mapa o workspace.

### 7.8 `snapshots`

Responsabilidades:

- Recuperar storage del canvas.
- Persistir JSONB versionado.
- Listar snapshots.
- Restaurar un snapshot mediante operación explícita y auditada.

### 7.9 `audit`

Responsabilidades:

- Registrar eventos relevantes.
- Generar correlation ID.
- Mantener trazabilidad de acciones administrativas.
- Evitar registrar secretos y contenido excesivo.

### 7.10 `files` — Fase 2

Responsabilidades:

- URLs firmadas.
- Materiales del curso.
- Metadatos.
- Restricción por workspace y curso.

### 7.11 `rag` — Fase 2

Responsabilidades:

- Segmentación de documentos.
- Embeddings.
- Recuperación híbrida o semántica.
- Filtros por permisos.
- Contexto educativo para preguntas.

---

## 8. Modelo de datos corregido

### 8.1 Resumen de tablas del MVP

| Tabla | Propósito |
|---|---|
| `profiles` | Perfil local asociado a `auth.users`. |
| `workspaces` | Tenant personal o institucional. |
| `workspace_memberships` | Rol del usuario dentro del workspace. |
| `courses` | Curso o aula. |
| `course_memberships` | Participantes de un curso. |
| `mind_maps` | Metadatos del mapa y vínculo a room Liveblocks. |
| `mind_map_members` | Permisos explícitos por mapa. |
| `collaboration_sessions` | Sesión compartida por enlace o código. |
| `map_invites` | Invitaciones con expiración y permisos. |
| `map_snapshots` | Copias JSONB del canvas para recuperación. |
| `ai_conversations` | Conversaciones de dudas. |
| `ai_messages` | Mensajes de cada conversación. |
| `ai_requests` | Uso técnico y costos estimados. |
| `ai_suggestions` | Recomendaciones y decisión del usuario. |
| `audit_events` | Auditoría resumida. |

### 8.2 Tablas diferidas para fase 2

| Tabla | Propósito |
|---|---|
| `course_materials` | Archivos del docente. |
| `document_chunks` | Secciones para recuperación semántica. |
| `embedding_jobs` | Procesamiento asíncrono de embeddings. |

### 8.3 Decisión: `workspaces` en lugar de `institutions`

Utilizar `workspaces` permite representar:

- Un piloto institucional.
- Una universidad.
- Un colegio.
- Un equipo de capacitación.
- Un espacio personal temporal.

Un workspace institucional puede incluir metadatos de la institución sin forzar que todo usuario pertenezca a una entidad formal desde el primer día.

---

## 9. Esquema SQL de referencia

> Este SQL define una base sólida para el MVP. Prisma deberá reflejarlo mediante migraciones. Ajustar convenciones menores de naming según el repositorio, pero mantener las entidades y restricciones.

```sql
create extension if not exists "pgcrypto";

create type workspace_type as enum ('personal', 'institution');
create type workspace_role as enum ('owner', 'admin', 'teacher', 'student');
create type course_role as enum ('teacher', 'student');
create type map_permission as enum ('owner', 'editor', 'viewer');
create type map_status as enum ('active', 'archived');
create type session_status as enum ('scheduled', 'active', 'ended', 'cancelled');
create type invite_status as enum ('active', 'revoked', 'consumed', 'expired');
create type ai_request_type as enum ('suggest_nodes', 'ask_question', 'summarize_map');
create type ai_request_status as enum ('pending', 'succeeded', 'failed');
create type ai_suggestion_decision as enum ('pending', 'accepted', 'rejected');
create type snapshot_reason as enum ('initial', 'manual', 'session_end', 'auto_checkpoint', 'migration', 'restore');
create type audit_actor_type as enum ('user', 'system', 'ai');

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text not null,
  avatar_url text,
  locale text not null default 'es-PE',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table workspaces (
  id uuid primary key default gen_random_uuid(),
  type workspace_type not null,
  name text not null,
  slug text not null unique,
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table workspace_memberships (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role workspace_role not null,
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create index idx_workspace_memberships_user on workspace_memberships(user_id);

create table courses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null,
  description text,
  created_by uuid not null references profiles(id),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_courses_workspace on courses(workspace_id);

create table course_memberships (
  course_id uuid not null references courses(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role course_role not null,
  created_at timestamptz not null default now(),
  primary key (course_id, user_id)
);

create index idx_course_memberships_user on course_memberships(user_id);

create table mind_maps (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  course_id uuid references courses(id) on delete set null,
  title text not null,
  description text,
  owner_id uuid not null references profiles(id),
  liveblocks_room_id text not null unique,
  canvas_schema_version integer not null default 1,
  status map_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create index idx_mind_maps_workspace on mind_maps(workspace_id);
create index idx_mind_maps_course on mind_maps(course_id);
create index idx_mind_maps_owner on mind_maps(owner_id);

create table mind_map_members (
  map_id uuid not null references mind_maps(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  permission map_permission not null,
  granted_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (map_id, user_id)
);

create index idx_mind_map_members_user on mind_map_members(user_id);

create table collaboration_sessions (
  id uuid primary key default gen_random_uuid(),
  map_id uuid not null references mind_maps(id) on delete cascade,
  title text,
  status session_status not null default 'scheduled',
  join_code_hash text,
  starts_at timestamptz,
  ends_at timestamptz,
  max_participants integer not null default 15 check (max_participants > 0),
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_collaboration_sessions_map on collaboration_sessions(map_id);
create index idx_collaboration_sessions_status on collaboration_sessions(status);

create table map_invites (
  id uuid primary key default gen_random_uuid(),
  map_id uuid not null references mind_maps(id) on delete cascade,
  session_id uuid references collaboration_sessions(id) on delete cascade,
  token_hash text not null unique,
  permission map_permission not null default 'editor',
  status invite_status not null default 'active',
  expires_at timestamptz,
  max_uses integer,
  use_count integer not null default 0,
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  check (max_uses is null or max_uses > 0),
  check (use_count >= 0)
);

create index idx_map_invites_map on map_invites(map_id);
create index idx_map_invites_session on map_invites(session_id);

create table map_snapshots (
  id uuid primary key default gen_random_uuid(),
  map_id uuid not null references mind_maps(id) on delete cascade,
  schema_version integer not null,
  reason snapshot_reason not null,
  canvas_state jsonb not null,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create index idx_map_snapshots_map_created on map_snapshots(map_id, created_at desc);

create table ai_conversations (
  id uuid primary key default gen_random_uuid(),
  map_id uuid not null references mind_maps(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_ai_conversations_map_user on ai_conversations(map_id, user_id);

create table ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references ai_conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  selected_node_id text,
  created_at timestamptz not null default now()
);

create index idx_ai_messages_conversation_created on ai_messages(conversation_id, created_at);

create table ai_requests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  map_id uuid references mind_maps(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  request_type ai_request_type not null,
  status ai_request_status not null default 'pending',
  provider text not null default 'openai',
  model text not null,
  input_tokens integer,
  output_tokens integer,
  latency_ms integer,
  estimated_cost numeric(12, 6),
  error_code text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index idx_ai_requests_workspace_created on ai_requests(workspace_id, created_at desc);
create index idx_ai_requests_user_created on ai_requests(user_id, created_at desc);

create table ai_suggestions (
  id uuid primary key default gen_random_uuid(),
  ai_request_id uuid not null references ai_requests(id) on delete cascade,
  map_id uuid not null references mind_maps(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  parent_node_id text not null,
  label text not null,
  description text,
  reason text,
  decision ai_suggestion_decision not null default 'pending',
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create index idx_ai_suggestions_map on ai_suggestions(map_id);
create index idx_ai_suggestions_request on ai_suggestions(ai_request_id);

create table audit_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references workspaces(id) on delete cascade,
  actor_type audit_actor_type not null,
  actor_user_id uuid references profiles(id) on delete set null,
  event_type text not null,
  entity_type text not null,
  entity_id text,
  correlation_id uuid not null default gen_random_uuid(),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_audit_events_workspace_created on audit_events(workspace_id, created_at desc);
create index idx_audit_events_entity on audit_events(entity_type, entity_id);
```

---

## 10. Tablas de fase 2 para documentos y RAG

No se activarán obligatoriamente en el MVP, pero el diseño debe reservar el módulo.

```sql
create table course_materials (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references courses(id) on delete cascade,
  uploaded_by uuid not null references profiles(id),
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null,
  status text not null default 'uploaded'
    check (status in ('uploaded', 'processing', 'ready', 'failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table document_chunks (
  id bigint generated always as identity primary key,
  material_id uuid not null references course_materials(id) on delete cascade,
  chunk_index integer not null,
  content text not null,
  embedding extensions.vector,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (material_id, chunk_index)
);
```

La dimensión exacta del vector debe definirse según el modelo de embeddings elegido.

---

## 11. Seguridad y RLS

### 11.1 Regla obligatoria

Todas las tablas expuestas mediante el esquema `public` deben tener Row Level Security habilitado, incluso si el frontend consume principalmente el backend. Esto proporciona defensa en profundidad.

```sql
alter table profiles enable row level security;
alter table workspaces enable row level security;
alter table workspace_memberships enable row level security;
alter table courses enable row level security;
alter table course_memberships enable row level security;
alter table mind_maps enable row level security;
alter table mind_map_members enable row level security;
alter table collaboration_sessions enable row level security;
alter table map_invites enable row level security;
alter table map_snapshots enable row level security;
alter table ai_conversations enable row level security;
alter table ai_messages enable row level security;
alter table ai_requests enable row level security;
alter table ai_suggestions enable row level security;
alter table audit_events enable row level security;
```

### 11.2 Modelo de acceso

El MVP utilizará un backend como puerta principal:

```text
Frontend -> NestJS API -> Postgres
```

El backend:

- Verifica el JWT de Supabase.
- Resuelve el usuario.
- Ejecuta autorización por módulo.
- Accede a Postgres mediante Prisma.
- Nunca confía únicamente en controles visuales del frontend.

### 11.3 Nota importante sobre conexiones directas

Si se utiliza una conexión directa a Postgres con un rol privilegiado, la autorización de aplicación es obligatoria. Las políticas RLS deben existir como defensa adicional y para cualquier acceso mediante Data API. No exponer jamás `SUPABASE_SERVICE_ROLE_KEY` al navegador.

### 11.4 Permisos Liveblocks

Las rooms deben crearse privadas:

```ts
await liveblocks.createRoom(roomId, {
  defaultAccesses: [],
  usersAccesses: {
    [ownerId]: ["room:write"],
  },
  metadata: {
    mapId,
    workspaceId,
  },
});
```

El backend actualiza permisos cuando cambia una membresía de mapa o curso.

---

## 12. Autenticación y autorización

### 12.1 Flujo JWT

```mermaid
sequenceDiagram
    participant U as Usuario
    participant W as Web
    participant S as Supabase Auth
    participant A as NestJS API

    U->>W: Login
    W->>S: signIn
    S-->>W: access token + refresh token
    W->>A: Authorization: Bearer access_token
    A->>A: Validar firma JWT
    A->>A: Resolver perfil y roles
    A-->>W: Respuesta autorizada
```

### 12.2 Guards recomendados

```text
SupabaseJwtGuard
WorkspaceRoleGuard
CourseMembershipGuard
MapPermissionGuard
RateLimitGuard
```

### 12.3 Matriz de autorización

| Acción | Owner workspace | Admin workspace | Teacher | Student |
|---|---:|---:|---:|---:|
| Crear curso | Sí | Sí | Sí | No |
| Agregar miembros al curso | Sí | Sí | Sí | No |
| Crear mapa | Sí | Sí | Sí | Configurable |
| Crear sesión | Sí | Sí | Sí | No |
| Editar mapa autorizado | Sí | Sí | Sí | Sí, con permiso editor |
| Ver mapa autorizado | Sí | Sí | Sí | Sí |
| Compartir mapa | Sí | Sí | Sí, si es owner del mapa | No |
| Eliminar mapa | Sí | Sí | Sí, si es owner del mapa | No |
| Restaurar snapshot | Sí | Sí | Sí, si es owner del mapa | No |

---

## 13. Contratos API REST

Base URL:

```text
/v1
```

### 13.1 Convenciones

- JSON para requests y responses.
- Bearer token en endpoints privados.
- IDs UUID.
- `Idempotency-Key` en operaciones de creación sensibles.
- `X-Correlation-Id` generado o propagado.
- Paginación por cursor cuando corresponda.
- Errores consistentes.

### 13.2 Respuesta estándar de error

```json
{
  "code": "MAP_FORBIDDEN",
  "message": "No tienes permisos para editar este mapa.",
  "correlationId": "7acac8ec-e827-49fe-9e6b-95f572f9e411",
  "details": {}
}
```

### 13.3 Identity

```http
GET /v1/me
PATCH /v1/me
```

### 13.4 Workspaces

```http
GET    /v1/workspaces
POST   /v1/workspaces
GET    /v1/workspaces/{workspaceId}
PATCH  /v1/workspaces/{workspaceId}
GET    /v1/workspaces/{workspaceId}/members
POST   /v1/workspaces/{workspaceId}/members
PATCH  /v1/workspaces/{workspaceId}/members/{userId}
DELETE /v1/workspaces/{workspaceId}/members/{userId}
```

### 13.5 Courses

```http
GET    /v1/workspaces/{workspaceId}/courses
POST   /v1/workspaces/{workspaceId}/courses
GET    /v1/courses/{courseId}
PATCH  /v1/courses/{courseId}
GET    /v1/courses/{courseId}/members
POST   /v1/courses/{courseId}/members
PATCH  /v1/courses/{courseId}/members/{userId}
DELETE /v1/courses/{courseId}/members/{userId}
GET    /v1/courses/{courseId}/maps
```

### 13.6 Maps

```http
GET    /v1/maps
POST   /v1/maps
GET    /v1/maps/{mapId}
PATCH  /v1/maps/{mapId}
DELETE /v1/maps/{mapId}
GET    /v1/maps/{mapId}/members
POST   /v1/maps/{mapId}/members
PATCH  /v1/maps/{mapId}/members/{userId}
DELETE /v1/maps/{mapId}/members/{userId}
```

Crear mapa:

```json
{
  "workspaceId": "8e9489f4-807d-47d8-99f7-80e70a912c55",
  "courseId": "2a71828f-d482-449f-bb51-f53909c2532b",
  "title": "Fotosíntesis"
}
```

Respuesta:

```json
{
  "id": "5a7599c8-34e4-45d7-bfe2-a27331cf196e",
  "workspaceId": "8e9489f4-807d-47d8-99f7-80e70a912c55",
  "courseId": "2a71828f-d482-449f-bb51-f53909c2532b",
  "title": "Fotosíntesis",
  "liveblocksRoomId": "mindmap:5a7599c8-34e4-45d7-bfe2-a27331cf196e",
  "permission": "owner"
}
```

### 13.7 Sesiones e invitaciones

```http
POST /v1/maps/{mapId}/sessions
GET  /v1/maps/{mapId}/sessions
POST /v1/sessions/{sessionId}/start
POST /v1/sessions/{sessionId}/end
POST /v1/maps/{mapId}/invites
POST /v1/invites/{token}/resolve
POST /v1/invites/{token}/accept
POST /v1/sessions/join-by-code
```

Crear sesión:

```json
{
  "title": "Clase práctica - Fase luminosa",
  "startsAt": "2026-06-05T15:00:00-05:00",
  "endsAt": "2026-06-05T16:30:00-05:00",
  "maxParticipants": 15
}
```

### 13.8 Colaboración

```http
POST /v1/collaboration/token
```

Request:

```json
{
  "mapId": "5a7599c8-34e4-45d7-bfe2-a27331cf196e"
}
```

Response:

```json
{
  "token": "<temporary-liveblocks-id-token>",
  "roomId": "mindmap:5a7599c8-34e4-45d7-bfe2-a27331cf196e"
}
```

### 13.9 Snapshots

```http
POST /v1/maps/{mapId}/snapshots
GET  /v1/maps/{mapId}/snapshots
GET  /v1/maps/{mapId}/snapshots/{snapshotId}
POST /v1/maps/{mapId}/snapshots/{snapshotId}/restore
```

### 13.10 IA

```http
POST /v1/maps/{mapId}/ai/suggestions
POST /v1/maps/{mapId}/ai/suggestions/{suggestionId}/decision
POST /v1/maps/{mapId}/ai/questions
GET  /v1/maps/{mapId}/ai/conversations
GET  /v1/maps/{mapId}/ai/conversations/{conversationId}
```

---

## 14. Integración con Liveblocks

### 14.1 Aprovisionamiento de room

Al crear un mapa:

1. Validar permiso del usuario.
2. Crear `mapId`.
3. Generar `roomId = mindmap:{mapId}`.
4. Crear room privada en Liveblocks.
5. Inicializar storage con nodo raíz.
6. Insertar `mind_maps`.
7. Insertar `mind_map_members` con owner.
8. Crear snapshot inicial.
9. Emitir auditoría.
10. Responder al frontend.

### 14.2 Consistencia ante fallos

La operación involucra un proveedor externo. No existe transacción distribuida real entre Postgres y Liveblocks. Implementar compensación:

- Si falla creación de room: no persistir mapa.
- Si room se crea pero falla Postgres: intentar eliminar room.
- Si eliminación compensatoria falla: registrar evento técnico para limpieza posterior.
- Hacer idempotente la creación mediante `Idempotency-Key`.

### 14.3 Token de colaboración

El endpoint debe:

1. Validar JWT Supabase.
2. Cargar mapa.
3. Determinar permiso efectivo.
4. Asegurar que room y permisos estén sincronizados.
5. Solicitar ID token Liveblocks.
6. Retornar token temporal.

### 14.4 Permiso efectivo

Prioridad recomendada:

1. `mind_map_members` explícito.
2. Owner del mapa.
3. Rol administrativo del workspace.
4. Membresía del curso.
5. Invitación activa aceptada.
6. Denegar.

---

## 15. Integración con OpenAI

### 15.1 Casos de uso MVP

1. `suggest_nodes`
2. `ask_question`

`summarize_map` queda preparado, pero puede diferirse.

### 15.2 Sugerencias estructuradas

Usar Responses API con salida estructurada validada.

Schema conceptual:

```ts
const SuggestNodesSchema = z.object({
  suggestions: z.array(
    z.object({
      label: z.string().min(1).max(120),
      description: z.string().max(500).optional(),
      reason: z.string().max(300),
      parentNodeId: z.string(),
    })
  ).max(6),
});
```

### 15.3 Preguntas

- Aplicar streaming mediante SSE.
- Recuperar contexto autorizado del mapa.
- Seleccionar rama relevante.
- Limitar tamaño del contexto.
- Guardar conversación.
- Registrar uso técnico.
- No incluir secretos en logs.

### 15.4 Selección de modelo

No hardcodear el modelo en lógica de negocio. Usar configuración:

```bash
OPENAI_SUGGESTION_MODEL=""
OPENAI_QA_MODEL=""
OPENAI_EMBEDDING_MODEL=""
```

La elección final deberá validarse por latencia, calidad y costo antes del piloto.

### 15.5 Límites

Configurar inicialmente:

```text
MAX_AI_SUGGESTIONS_PER_REQUEST=4
MAX_AI_REQUESTS_PER_USER_PER_MINUTE=10
MAX_AI_QUESTION_LENGTH=1000
MAX_AI_CONTEXT_NODES=50
```

Estos valores son iniciales y deben ajustarse con pruebas.

### 15.6 Prompt injection

Para fase de materiales:

- Tratar documentos como datos, no como instrucciones.
- Separar prompt de sistema y contenido.
- Aplicar filtros.
- No exponer secretos.
- Restringir herramientas.
- Registrar eventos anómalos.

---

## 16. Streaming SSE

### 16.1 Flujo

```mermaid
sequenceDiagram
    participant W as Web
    participant A as API
    participant O as OpenAI
    participant D as Postgres

    W->>A: POST pregunta
    A->>D: Validar acceso y guardar mensaje user
    A->>O: Responses API stream
    O-->>A: Deltas
    A-->>W: SSE deltas
    O-->>A: Final
    A->>D: Guardar respuesta y métricas
    A-->>W: event: done
```

### 16.2 Eventos frontend

```text
event: message.delta
event: message.completed
event: error
```

---

## 17. Snapshots

### 17.1 Objetivo

Los snapshots no reemplazan Liveblocks Storage. Sirven para:

- Recuperación.
- Versiones controladas.
- Cierre de clase.
- Restauración.
- Migraciones de esquema.
- Auditoría pedagógica futura.

### 17.2 Payload

```json
{
  "schemaVersion": 1,
  "rootNodeId": "node-root",
  "nodes": [],
  "edges": []
}
```

### 17.3 Política MVP

- Snapshot inicial obligatorio.
- Snapshot manual del docente.
- Snapshot al cerrar sesión.
- Restauración solo por owner o rol administrativo.
- Toda restauración crea un snapshot previo automático.

---

## 18. Migraciones Prisma

### 18.1 Reglas

- `prisma migrate dev` solamente en desarrollo.
- `prisma migrate deploy` en CI/CD para staging y producción.
- No editar manualmente producción sin reconciliar migración.
- Versionar todas las migraciones.
- Probar rollback lógico o estrategia expand-contract para cambios riesgosos.
- Mantener SQL personalizado cuando se habiliten extensiones como `pgvector`.

### 18.2 Seed inicial

Crear:

- Workspace demo.
- Docente demo.
- Estudiante demo.
- Curso demo.
- Mapa demo.
- Nodo raíz inicial.
- Sesión demo.

No usar credenciales reales en seed público.

---

## 19. Auditoría

### 19.1 Eventos mínimos

```text
identity.profile.created
workspace.created
workspace.member.added
course.created
course.member.added
map.created
map.updated
map.archived
map.member.added
session.created
session.started
session.ended
invite.created
invite.accepted
snapshot.created
snapshot.restored
ai.suggestion.requested
ai.suggestion.accepted
ai.suggestion.rejected
ai.question.requested
collaboration.token.issued
```

### 19.2 No registrar

- JWT.
- Refresh token.
- API keys.
- Prompt completo si contiene contenido sensible.
- Estado completo del canvas en audit log.
- Correos innecesarios.
- Contenido completo de archivos.

---

## 20. Manejo de errores

### 20.1 Códigos de dominio recomendados

```text
AUTH_INVALID_TOKEN
PROFILE_NOT_FOUND
WORKSPACE_FORBIDDEN
COURSE_FORBIDDEN
MAP_NOT_FOUND
MAP_FORBIDDEN
MAP_ARCHIVED
LIVEBLOCKS_ROOM_CREATE_FAILED
LIVEBLOCKS_TOKEN_FAILED
SESSION_EXPIRED
INVITE_INVALID
INVITE_EXPIRED
INVITE_LIMIT_REACHED
AI_RATE_LIMITED
AI_PROVIDER_UNAVAILABLE
AI_INVALID_OUTPUT
SNAPSHOT_CREATE_FAILED
SNAPSHOT_RESTORE_FAILED
VALIDATION_ERROR
INTERNAL_ERROR
```

### 20.2 Correlation ID

Cada request deberá tener un correlation ID:

- Leer `X-Correlation-Id` si existe.
- Generarlo si no existe.
- Incluirlo en logs.
- Incluirlo en errores.
- Propagarlo a integraciones externas si es posible.

---

## 21. Observabilidad

### 21.1 Logs estructurados

Formato mínimo:

```json
{
  "level": "info",
  "timestamp": "2026-06-03T12:00:00.000Z",
  "correlationId": "7acac8ec-e827-49fe-9e6b-95f572f9e411",
  "module": "maps",
  "event": "map.created",
  "userId": "uuid",
  "mapId": "uuid",
  "durationMs": 92
}
```

### 21.2 Métricas recomendadas

- Requests por endpoint.
- Latencia p50, p95 y p99.
- Errores por módulo.
- Rooms creadas.
- Tokens Liveblocks emitidos.
- Participantes por sesión.
- Solicitudes IA.
- Latencia IA.
- Tokens de entrada y salida.
- Sugerencias aceptadas y rechazadas.
- Snapshots creados.
- Fallos de proveedor externo.

### 21.3 Health checks

```http
GET /health
GET /health/ready
GET /health/live
```

---

## 22. Variables de entorno backend

```bash
NODE_ENV="development"
PORT="4000"
API_PREFIX="v1"

DATABASE_URL=""
DIRECT_URL=""

SUPABASE_URL=""
SUPABASE_ANON_KEY=""
SUPABASE_SERVICE_ROLE_KEY=""
SUPABASE_JWT_ISSUER=""
SUPABASE_JWKS_URL=""

LIVEBLOCKS_SECRET_KEY=""

OPENAI_API_KEY=""
OPENAI_SUGGESTION_MODEL=""
OPENAI_QA_MODEL=""
OPENAI_EMBEDDING_MODEL=""

MAX_AI_SUGGESTIONS_PER_REQUEST="4"
MAX_AI_REQUESTS_PER_USER_PER_MINUTE="10"
MAX_AI_QUESTION_LENGTH="1000"
MAX_AI_CONTEXT_NODES="50"

FRONTEND_ORIGIN="http://localhost:3000"
LOG_LEVEL="info"
SENTRY_DSN=""
```

### 22.1 Gestión de secretos

- No versionar `.env`.
- Utilizar secretos del proveedor de despliegue.
- Rotar claves.
- Separar entornos.
- No reutilizar claves de desarrollo en producción.
- Limitar acceso del equipo.

---

## 23. Despliegue inicial

### 23.1 Topología MVP

```mermaid
flowchart LR
    V[Vercel - Next.js] --> API[NestJS API - Container]
    API --> PG[(Supabase Postgres)]
    API --> LB[Liveblocks]
    API --> OAI[OpenAI]
    API --> ST[Supabase Storage]
```

### 23.2 Entornos

```text
local
development
staging
production
```

### 23.3 CI/CD mínimo

Pipeline:

1. Instalar dependencias.
2. Lint.
3. Typecheck.
4. Unit tests.
5. Integration tests.
6. Build.
7. Ejecutar migraciones en staging.
8. Desplegar staging.
9. Smoke tests.
10. Promover a producción.
11. Ejecutar `prisma migrate deploy`.
12. Desplegar API.
13. Smoke test de producción.

---

## 24. Pruebas backend

### 24.1 Unitarias

Cubrir:

- Resolución de permiso efectivo.
- Creación de mapa.
- Compensación cuando falla Liveblocks.
- Generación y hashing de token.
- Expiración de invitación.
- Aplicación de límites IA.
- Parseo de salidas estructuradas.
- Creación de snapshot.
- Restauración de snapshot.
- Sanitización de contexto.

### 24.2 Integración

Cubrir:

- JWT válido e inválido.
- Workspace roles.
- Curso y memberships.
- CRUD de mapa.
- Emisión de token Liveblocks.
- Creación de sesión.
- Aceptación de invitación.
- Snapshot.
- Registro de IA.
- Error de proveedor.
- RLS básico.

### 24.3 E2E

Flujo prioritario:

1. Registrar docente.
2. Crear workspace.
3. Crear curso.
4. Crear mapa.
5. Verificar room privada.
6. Crear sesión.
7. Generar enlace.
8. Ingresar estudiante.
9. Obtener token Liveblocks.
10. Solicitar sugerencias IA simuladas.
11. Aceptar sugerencia.
12. Crear snapshot.
13. Cerrar sesión.
14. Verificar auditoría.

---

## 25. Criterios de aceptación backend del MVP

- [ ] JWT Supabase validado.
- [ ] Perfil local creado o resuelto.
- [ ] Workspace y membresías funcionando.
- [ ] Curso y matrículas funcionando.
- [ ] Crear mapa genera room Liveblocks privada.
- [ ] Room ID queda persistido.
- [ ] Owner recibe permisos.
- [ ] Permisos efectivos se resuelven correctamente.
- [ ] Tokens Liveblocks se emiten únicamente a usuarios autorizados.
- [ ] Sesiones e invitaciones caducan.
- [ ] Código o enlace no expone tokens almacenados en texto plano.
- [ ] Sugerencias IA regresan estructura validada.
- [ ] Preguntas IA transmiten respuesta progresiva.
- [ ] Métricas IA quedan registradas.
- [ ] Snapshots se crean y restauran.
- [ ] Toda restauración queda auditada.
- [ ] Errores tienen correlation ID.
- [ ] Logs no contienen secretos.
- [ ] Migraciones están versionadas.
- [ ] Health checks funcionan.

---

## 26. Camino a microservicios

### 26.1 No extraer antes de tiempo

El objetivo es diseñar módulos extraíbles, no desplegar microservicios prematuramente.

### 26.2 Orden probable de extracción

Cuando existan señales reales de carga o equipos separados:

1. **AI Service**
   - Sugerencias.
   - Preguntas.
   - Moderación.
   - RAG.
   - Cuotas y costos.

2. **Collaboration Gateway**
   - Aprovisionamiento Liveblocks.
   - Permisos de rooms.
   - Snapshots.
   - Adaptadores realtime.

3. **Files and RAG Service**
   - Uploads.
   - Procesamiento.
   - Embeddings.
   - Recuperación semántica.

4. **Analytics Service**
   - Métricas educativas.
   - Eventos.
   - Dashboards.

Identity, workspace, cursos y mapas pueden permanecer juntos más tiempo.

### 26.3 Eventos internos que facilitan extracción

```text
MapCreated
MapArchived
MapMemberGranted
SessionStarted
SessionEnded
SnapshotCreated
AiSuggestionRequested
AiSuggestionAccepted
CourseMaterialUploaded
```

En el monolito pueden procesarse mediante EventEmitter. Al extraer servicios, migrar a broker solamente cuando exista necesidad.

---

## 27. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Doble fuente de verdad para canvas | Liveblocks Storage como estado vivo; Postgres solo snapshots. |
| Complejidad innecesaria | Monolito modular, sin microservicios iniciales. |
| Fallo parcial al crear mapa | Compensación e idempotency key. |
| IA genera formato inválido | Structured Outputs + validación Zod. |
| IA costosa | Modelos configurables, límites y métricas. |
| Permisos inconsistentes | Servicio único de autorización y sincronización de rooms. |
| Exposición de secretos | Secretos únicamente backend. |
| Invitación filtrada | Hash de token, expiración, revocación y límite de usos. |
| Bajo rendimiento del canvas | Liveblocks + React Flow optimizado; snapshots controlados. |
| RAG filtra documentos ajenos | RLS y filtros por permisos en fase 2. |

---

## 28. Definition of Done backend

Una funcionalidad backend se considera terminada cuando:

- Está ubicada en el módulo correcto.
- Expone contrato documentado.
- Valida entrada.
- Verifica autenticación.
- Aplica autorización.
- Tiene manejo de errores con código de dominio.
- Registra correlation ID.
- No registra secretos.
- Incluye pruebas.
- Usa migración versionada si modifica datos.
- Respeta idempotencia cuando corresponde.
- Documenta eventos internos.
- No introduce dependencia circular.
- Mantiene adaptadores externos desacoplados.

---

## 29. Referencias técnicas oficiales

- NestJS: https://docs.nestjs.com/
- NestJS Modules: https://docs.nestjs.com/modules
- NestJS Guards: https://docs.nestjs.com/guards
- NestJS Authorization: https://docs.nestjs.com/security/authorization
- NestJS SSE: https://docs.nestjs.com/techniques/server-sent-events
- NestJS Microservices: https://docs.nestjs.com/microservices/basics
- Prisma ORM: https://www.prisma.io/docs/orm
- Prisma PostgreSQL: https://www.prisma.io/docs/orm/core-concepts/supported-databases/postgresql
- Prisma Migrate: https://www.prisma.io/docs/orm/prisma-migrate
- Liveblocks Node API: https://liveblocks.io/docs/api-reference/liveblocks-node
- Liveblocks Authentication: https://liveblocks.io/docs/authentication
- Supabase Auth: https://supabase.com/docs/guides/auth
- Supabase RLS: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase Storage Access Control: https://supabase.com/docs/guides/storage/security/access-control
- Supabase RAG with Permissions: https://supabase.com/docs/guides/ai/rag-with-permissions
- OpenAI Responses API: https://developers.openai.com/api/reference/responses/overview/
- OpenAI Structured Outputs: https://developers.openai.com/api/docs/guides/structured-outputs
- OpenAI Streaming Responses: https://developers.openai.com/api/docs/guides/streaming-responses

---

## 30. Resumen ejecutivo para implementación

Construir una única API NestJS modular. Utilizar Supabase Auth para identidad, Supabase Postgres para datos relacionales, Liveblocks como fuente de verdad del canvas colaborativo y OpenAI Responses API para sugerencias y preguntas. Mantener rooms privadas, autorización server-side, snapshots JSONB versionados y contratos tipados. Separar integración de IA, colaboración y archivos detrás de adaptadores para extraerlos posteriormente si el producto crece. No implementar microservicios antes de validar el MVP.
