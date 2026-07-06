const { createHash } = require('crypto');
const { existsSync, readFileSync } = require('fs');
const { resolve } = require('path');
const { PrismaClient } = require('@prisma/client');

loadEnv();

const prisma = new PrismaClient();

const ids = {
  teacher: '11111111-1111-4111-8111-111111111111',
  student: '22222222-2222-4222-8222-222222222222',
  workspace: '33333333-3333-4333-8333-333333333333',
  course: '44444444-4444-4444-8444-444444444444',
  map: '55555555-5555-4555-8555-555555555555',
  session: '66666666-6666-4666-8666-666666666666',
  invite: '77777777-7777-4777-8777-777777777777',
  snapshot: '88888888-8888-4888-8888-888888888888',
  conversation: '99999999-9999-4999-8999-999999999999',
  userMessage: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  assistantMessage: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  aiRequest: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  suggestionOne: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  suggestionTwo: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
};

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });

async function main() {
  await prisma.profile.upsert({
    where: { id: ids.teacher },
    update: {
      email: 'docente.demo@mindmap.live',
      displayName: 'Docente Demo',
      locale: 'es-PE',
    },
    create: {
      id: ids.teacher,
      email: 'docente.demo@mindmap.live',
      displayName: 'Docente Demo',
      locale: 'es-PE',
    },
  });

  await prisma.profile.upsert({
    where: { id: ids.student },
    update: {
      email: 'estudiante.demo@mindmap.live',
      displayName: 'Estudiante Demo',
      locale: 'es-PE',
    },
    create: {
      id: ids.student,
      email: 'estudiante.demo@mindmap.live',
      displayName: 'Estudiante Demo',
      locale: 'es-PE',
    },
  });

  await prisma.workspace.upsert({
    where: { id: ids.workspace },
    update: {
      type: 'institution',
      name: 'Institucion Demo MindMap Live',
      slug: 'mindmap-demo',
    },
    create: {
      id: ids.workspace,
      type: 'institution',
      name: 'Institucion Demo MindMap Live',
      slug: 'mindmap-demo',
      createdBy: ids.teacher,
    },
  });

  await prisma.workspaceMembership.upsert({
    where: {
      workspaceId_userId: {
        workspaceId: ids.workspace,
        userId: ids.teacher,
      },
    },
    update: { role: 'owner' },
    create: {
      workspaceId: ids.workspace,
      userId: ids.teacher,
      role: 'owner',
    },
  });

  await prisma.workspaceMembership.upsert({
    where: {
      workspaceId_userId: {
        workspaceId: ids.workspace,
        userId: ids.student,
      },
    },
    update: { role: 'student' },
    create: {
      workspaceId: ids.workspace,
      userId: ids.student,
      role: 'student',
    },
  });

  await prisma.course.upsert({
    where: { id: ids.course },
    update: {
      name: 'Biologia - Fotosintesis',
      description: 'Curso demo para validar mapas mentales colaborativos.',
    },
    create: {
      id: ids.course,
      workspaceId: ids.workspace,
      name: 'Biologia - Fotosintesis',
      description: 'Curso demo para validar mapas mentales colaborativos.',
      createdBy: ids.teacher,
    },
  });

  await prisma.courseMembership.upsert({
    where: {
      courseId_userId: {
        courseId: ids.course,
        userId: ids.teacher,
      },
    },
    update: { role: 'teacher' },
    create: {
      courseId: ids.course,
      userId: ids.teacher,
      role: 'teacher',
    },
  });

  await prisma.courseMembership.upsert({
    where: {
      courseId_userId: {
        courseId: ids.course,
        userId: ids.student,
      },
    },
    update: { role: 'student' },
    create: {
      courseId: ids.course,
      userId: ids.student,
      role: 'student',
    },
  });

  await prisma.mindMap.upsert({
    where: { id: ids.map },
    update: {
      title: 'Mapa demo: Fotosintesis',
      description: 'Mapa mental inicial para probar colaboracion, IA y snapshots.',
      status: 'active',
      archivedAt: null,
    },
    create: {
      id: ids.map,
      workspaceId: ids.workspace,
      courseId: ids.course,
      title: 'Mapa demo: Fotosintesis',
      description: 'Mapa mental inicial para probar colaboracion, IA y snapshots.',
      ownerId: ids.teacher,
      liveblocksRoomId: `mindmap:${ids.map}`,
      canvasSchemaVersion: 1,
      status: 'active',
    },
  });

  await prisma.mindMapMember.upsert({
    where: {
      mapId_userId: {
        mapId: ids.map,
        userId: ids.teacher,
      },
    },
    update: { permission: 'owner', grantedBy: ids.teacher },
    create: {
      mapId: ids.map,
      userId: ids.teacher,
      permission: 'owner',
      grantedBy: ids.teacher,
    },
  });

  await prisma.mindMapMember.upsert({
    where: {
      mapId_userId: {
        mapId: ids.map,
        userId: ids.student,
      },
    },
    update: { permission: 'editor', grantedBy: ids.teacher },
    create: {
      mapId: ids.map,
      userId: ids.student,
      permission: 'editor',
      grantedBy: ids.teacher,
    },
  });

  await prisma.collaborationSession.upsert({
    where: { id: ids.session },
    update: {
      title: 'Clase practica - Fase luminosa',
      status: 'active',
      maxParticipants: 15,
    },
    create: {
      id: ids.session,
      mapId: ids.map,
      title: 'Clase practica - Fase luminosa',
      status: 'active',
      joinCodeHash: sha256('DEMO-2026'),
      startsAt: new Date('2026-06-05T15:00:00-05:00'),
      endsAt: new Date('2026-06-05T16:30:00-05:00'),
      maxParticipants: 15,
      createdBy: ids.teacher,
    },
  });

  await prisma.mapInvite.upsert({
    where: { id: ids.invite },
    update: {
      permission: 'editor',
      status: 'active',
      maxUses: 30,
    },
    create: {
      id: ids.invite,
      mapId: ids.map,
      sessionId: ids.session,
      tokenHash: sha256('demo-invite-token'),
      permission: 'editor',
      status: 'active',
      expiresAt: new Date('2026-12-31T23:59:59-05:00'),
      maxUses: 30,
      createdBy: ids.teacher,
    },
  });

  await prisma.mapSnapshot.upsert({
    where: { id: ids.snapshot },
    update: {
      schemaVersion: 1,
      reason: 'initial',
      canvasState: demoCanvasState(),
      createdBy: ids.teacher,
    },
    create: {
      id: ids.snapshot,
      mapId: ids.map,
      schemaVersion: 1,
      reason: 'initial',
      canvasState: demoCanvasState(),
      createdBy: ids.teacher,
    },
  });

  await prisma.aiConversation.upsert({
    where: { id: ids.conversation },
    update: {
      title: 'Como ocurre la fotosintesis?',
    },
    create: {
      id: ids.conversation,
      mapId: ids.map,
      userId: ids.student,
      title: 'Como ocurre la fotosintesis?',
    },
  });

  await prisma.aiMessage.upsert({
    where: { id: ids.userMessage },
    update: {
      content: 'Puedes explicarme la fase luminosa en palabras simples?',
    },
    create: {
      id: ids.userMessage,
      conversationId: ids.conversation,
      role: 'user',
      content: 'Puedes explicarme la fase luminosa en palabras simples?',
      selectedNodeId: 'node-light-phase',
    },
  });

  await prisma.aiMessage.upsert({
    where: { id: ids.assistantMessage },
    update: {
      content: 'La fase luminosa convierte energia de la luz en energia quimica usando clorofila, agua y luz solar.',
    },
    create: {
      id: ids.assistantMessage,
      conversationId: ids.conversation,
      role: 'assistant',
      content: 'La fase luminosa convierte energia de la luz en energia quimica usando clorofila, agua y luz solar.',
      selectedNodeId: 'node-light-phase',
    },
  });

  await prisma.aiRequest.upsert({
    where: { id: ids.aiRequest },
    update: {
      status: 'succeeded',
      model: process.env.OPENAI_SUGGESTION_MODEL || 'gpt-4.1-mini',
    },
    create: {
      id: ids.aiRequest,
      workspaceId: ids.workspace,
      mapId: ids.map,
      userId: ids.student,
      requestType: 'suggest_nodes',
      status: 'succeeded',
      provider: 'openai',
      model: process.env.OPENAI_SUGGESTION_MODEL || 'gpt-4.1-mini',
      inputTokens: 420,
      outputTokens: 160,
      latencyMs: 980,
      estimatedCost: '0.000420',
      completedAt: new Date(),
    },
  });

  await prisma.aiSuggestion.upsert({
    where: { id: ids.suggestionOne },
    update: {
      decision: 'accepted',
      decidedAt: new Date(),
    },
    create: {
      id: ids.suggestionOne,
      mapId: ids.map,
      userId: ids.student,
      parentNodeId: 'node-root',
      label: 'Clorofila',
      description: 'Pigmento que captura energia luminosa.',
      reason: 'Concepto clave para explicar la fotosintesis.',
      decision: 'accepted',
      decidedAt: new Date(),
    },
  });

  await prisma.aiSuggestion.upsert({
    where: { id: ids.suggestionTwo },
    update: {
      decision: 'pending',
      decidedAt: null,
    },
    create: {
      id: ids.suggestionTwo,
      mapId: ids.map,
      userId: ids.student,
      parentNodeId: 'node-root',
      label: 'Ciclo de Calvin',
      description: 'Proceso que fija CO2 para formar azucares.',
      reason: 'Complementa la fase luminosa con la fase oscura.',
      decision: 'pending',
    },
  });

  await prisma.auditEvent.createMany({
    data: [
      {
        event: 'workspace.created',
        actorId: ids.teacher,
        actorType: 'user',
        workspaceId: ids.workspace,
        entityType: 'workspace',
        entityId: ids.workspace,
        metadata: { seed: true },
      },
      {
        event: 'course.created',
        actorId: ids.teacher,
        actorType: 'user',
        workspaceId: ids.workspace,
        entityType: 'course',
        entityId: ids.course,
        metadata: { seed: true },
      },
      {
        event: 'map.created',
        actorId: ids.teacher,
        actorType: 'user',
        workspaceId: ids.workspace,
        mapId: ids.map,
        entityType: 'mind_map',
        entityId: ids.map,
        metadata: { seed: true },
      },
      {
        event: 'snapshot.created',
        actorId: ids.teacher,
        actorType: 'user',
        workspaceId: ids.workspace,
        mapId: ids.map,
        entityType: 'map_snapshot',
        entityId: ids.snapshot,
        metadata: { seed: true },
      },
    ],
    skipDuplicates: true,
  });

  const counts = await Promise.all([
    prisma.profile.count(),
    prisma.workspace.count(),
    prisma.course.count(),
    prisma.mindMap.count(),
    prisma.collaborationSession.count(),
    prisma.mapSnapshot.count(),
    prisma.aiConversation.count(),
    prisma.auditEvent.count(),
  ]);

  console.log('Seed demo aplicado.');
  console.log(
    JSON.stringify(
      {
        profiles: counts[0],
        workspaces: counts[1],
        courses: counts[2],
        mindMaps: counts[3],
        sessions: counts[4],
        snapshots: counts[5],
        aiConversations: counts[6],
        auditEvents: counts[7],
      },
      null,
      2,
    ),
  );
}

function demoCanvasState() {
  return {
    schemaVersion: 1,
    rootNodeId: 'node-root',
    nodes: [
      {
        id: 'node-root',
        label: 'Fotosintesis',
        position: { x: 0, y: 0 },
      },
      {
        id: 'node-light-phase',
        label: 'Fase luminosa',
        position: { x: -220, y: 160 },
      },
      {
        id: 'node-calvin-cycle',
        label: 'Ciclo de Calvin',
        position: { x: 220, y: 160 },
      },
    ],
    edges: [
      { id: 'edge-root-light', source: 'node-root', target: 'node-light-phase' },
      { id: 'edge-root-calvin', source: 'node-root', target: 'node-calvin-cycle' },
    ],
  };
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function loadEnv() {
  const envPath = resolve(process.cwd(), '.env');

  if (!existsSync(envPath)) {
    return;
  }

  const content = readFileSync(envPath, 'utf8');

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();

    if (!line || line.startsWith('#')) {
      continue;
    }

    const separatorIndex = line.indexOf('=');

    if (separatorIndex === -1) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim();
    const value = stripQuotes(line.slice(separatorIndex + 1).trim());

    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function stripQuotes(value) {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }

  return value;
}
