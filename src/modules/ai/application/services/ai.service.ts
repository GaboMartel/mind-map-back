import { Injectable } from '@nestjs/common';
import { DomainError } from '../../../../common/errors/domain-error';
import { AppConfigService } from '../../../../config/app-config.service';
import { AuditService } from '../../../audit/application/services/audit.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { AccessControlService } from '../../../../common/access/access-control.service';

@Injectable()
export class AiService {
  constructor(
    private readonly config: AppConfigService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: AccessControlService,
  ) {}

  async suggestNodes(
    userId: string,
    mapId: string,
    input: {
      selectedNodeId?: string;
      prompt?: string;
      maxSuggestions?: number;
      rootTopic?: string;
    },
  ) {
    await this.access.requireMapEditable(userId, mapId);
    const map = await this.prisma.client.mindMap.findUnique({
      where: { id: mapId },
      select: { title: true, description: true, workspaceId: true },
    });
    if (!map)
      throw new DomainError('MAP_NOT_FOUND', 'Mapa no encontrado.', 404);
    const startedAt = Date.now();
    const rootTopic = this.getRootTopic(input.rootTopic, map?.title);

    if (input.prompt?.trim()) {
      await this.assertWithinMindMapTopic(
        this.config.suggestionModel,
        rootTopic,
        input.prompt,
        'generar sugerencias',
      );
    }

    const maxSuggestions = Math.min(
      Math.max(
        Number(input.maxSuggestions ?? this.config.maxAiSuggestionsPerRequest),
        1,
      ),
      this.config.maxAiSuggestionsPerRequest,
    );
    const prompt = [
      'Eres un asistente educativo para crear mapas mentales colaborativos.',
      'Solo puedes trabajar dentro del tema principal del mapa. Si algo no pertenece al tema, no lo desarrolles.',
      'Devuelve SOLO JSON valido, sin markdown.',
      `Tema principal del nodo raiz: ${rootTopic}.`,
      `Mapa: ${map?.title ?? rootTopic}.`,
      map?.description
        ? `Descripcion del mapa: ${map.description}.`
        : undefined,
      `Nodo seleccionado: ${input.selectedNodeId ?? 'node-root'}.`,
      input.prompt
        ? `Enfoque solicitado por el usuario: ${input.prompt}.`
        : undefined,
      `Genera ${maxSuggestions} sugerencias de nodos secundarios.`,
      'Formato exacto: {"suggestions":[{"label":"...","description":"...","reason":"...","parentNodeId":"..."}]}',
      'Usa etiquetas breves y utiles para clase. No inventes datos sensibles.',
    ]
      .filter(Boolean)
      .join('\n');
    const generated = await this.generateGeminiTextOrFallback(
      this.config.suggestionModel,
      prompt,
      {
        responseMimeType: 'application/json',
        temperature: 0.35,
      },
      () =>
        this.buildFallbackSuggestions(
          input.prompt,
          input.selectedNodeId ?? 'node-root',
          maxSuggestions,
        ),
    );
    const parsed = this.parseSuggestions(
      generated,
      input.selectedNodeId ?? 'node-root',
      maxSuggestions,
    );
    const request = await this.prisma.client.aiRequest.create({
      data: {
        workspaceId: map.workspaceId,
        mapId,
        userId,
        requestType: 'suggest_nodes',
        status: 'succeeded',
        provider: this.config.geminiApiKey ? 'gemini' : 'local-fallback',
        model: this.config.suggestionModel,
        latencyMs: Date.now() - startedAt,
        completedAt: new Date(),
      },
    });
    const suggestions = await Promise.all(
      parsed.map((item) =>
        this.prisma.client.aiSuggestion.create({
          data: { ...item, mapId, userId, aiRequestId: request.id },
        }),
      ),
    );

    await this.audit.record({
      event: 'ai.suggestion.requested',
      actorId: userId,
      mapId,
      entityType: 'mind_map',
      entityId: mapId,
    });

    return {
      suggestions,
      requestId: request.id,
      dataProcessingNotice:
        'El contenido fue procesado por IA para generar recomendaciones editables.',
    };
  }

  async askQuestion(
    userId: string,
    mapId: string,
    input: { question: string; rootTopic?: string },
  ) {
    await this.access.mapPermission(userId, mapId);
    if (input.question.length > this.config.maxAiQuestionLength) {
      throw new DomainError(
        'AI_RATE_LIMITED',
        'La pregunta excede el limite permitido.',
        429,
      );
    }

    const map = await this.prisma.client.mindMap.findUnique({
      where: { id: mapId },
      select: { title: true, description: true, workspaceId: true },
    });
    if (!map)
      throw new DomainError('MAP_NOT_FOUND', 'Mapa no encontrado.', 404);
    const startedAt = Date.now();
    const rootTopic = this.getRootTopic(input.rootTopic, map?.title);
    await this.assertWithinMindMapTopic(
      this.config.qaModel,
      rootTopic,
      input.question,
      'responder preguntas',
    );

    const answer = await this.generateGeminiTextOrFallback(
      this.config.qaModel,
      [
        'Eres un asistente educativo para responder dudas sobre un mapa mental.',
        'Responde exclusivamente sobre el tema principal del mapa. No incluyas informacion externa no relacionada.',
        'Responde en espanol claro, breve y util para estudiantes.',
        'No digas que tienes acceso al canvas completo si no se te proporciono.',
        `Tema principal del nodo raiz: ${rootTopic}.`,
        `Mapa: ${map?.title ?? rootTopic}.`,
        map?.description
          ? `Descripcion del mapa: ${map.description}.`
          : undefined,
        `Pregunta: ${input.question}`,
      ]
        .filter(Boolean)
        .join('\n'),
      { temperature: 0.45 },
      () =>
        'Gemini alcanzo su cuota temporalmente. El mapa sigue operativo; intenta de nuevo en unos minutos o revisa cuota/billing del proyecto en Google AI Studio.',
    );

    await this.prisma.client.aiConversation.create({
      data: {
        mapId,
        userId,
        title: input.question.slice(0, 80),
        messages: {
          create: [
            { role: 'user', content: input.question },
            { role: 'assistant', content: answer },
          ],
        },
      },
    });
    await this.prisma.client.aiRequest.create({
      data: {
        workspaceId: map.workspaceId,
        mapId,
        userId,
        requestType: 'ask_question',
        status: 'succeeded',
        provider: this.config.geminiApiKey ? 'gemini' : 'local-fallback',
        model: this.config.qaModel,
        latencyMs: Date.now() - startedAt,
        completedAt: new Date(),
      },
    });

    await this.audit.record({
      event: 'ai.question.requested',
      actorId: userId,
      mapId,
      entityType: 'mind_map',
      entityId: mapId,
    });

    return {
      answer,
      dataProcessingNotice:
        'La pregunta y el contexto del mapa fueron procesados por IA.',
    };
  }

  async decideSuggestion(
    userId: string,
    mapId: string,
    suggestionId: string,
    decision: 'accepted' | 'rejected',
  ) {
    await this.access.requireMapEditable(userId, mapId);
    const suggestion = await this.prisma.client.aiSuggestion.findFirst({
      where: { id: suggestionId, mapId, userId },
    });
    if (!suggestion)
      throw new DomainError(
        'AI_SUGGESTION_NOT_FOUND',
        'Sugerencia no encontrada.',
        404,
      );
    if (suggestion.decision !== 'pending') {
      throw new DomainError(
        'AI_SUGGESTION_ALREADY_DECIDED',
        'La sugerencia ya fue procesada.',
        409,
      );
    }
    const updated = await this.prisma.client.aiSuggestion.update({
      where: { id: suggestionId },
      data: { decision, decidedAt: new Date() },
    });
    await this.audit.record({
      event: `ai.suggestion.${decision}`,
      actorId: userId,
      actorType: 'user',
      mapId,
      entityType: 'ai_suggestion',
      entityId: suggestionId,
    });
    return updated;
  }

  async summarizeMap(
    userId: string,
    mapId: string,
    input: {
      rootTopic?: string;
      nodes: Array<Record<string, unknown>>;
      edges?: Array<Record<string, unknown>>;
    },
  ) {
    await this.access.mapPermission(userId, mapId);
    const map = await this.prisma.client.mindMap.findUnique({
      where: { id: mapId },
    });
    if (!map)
      throw new DomainError('MAP_NOT_FOUND', 'Mapa no encontrado.', 404);
    const topic = this.getRootTopic(input.rootTopic, map.title);
    const compactNodes = input.nodes.slice(0, 200).map((node) => ({
      id: node.id,
      label:
        node.label ?? (node.data as Record<string, unknown> | undefined)?.label,
    }));
    const startedAt = Date.now();
    const summary = await this.generateGeminiTextOrFallback(
      this.config.qaModel,
      [
        'Resume un mapa mental educativo en espanol.',
        'Devuelve un parrafo breve y luego hasta cinco conceptos principales.',
        `Tema: ${topic}`,
        `Nodos: ${JSON.stringify(compactNodes)}`,
      ].join('\n'),
      { temperature: 0.3 },
      () =>
        `Resumen de ${topic}: el mapa contiene ${input.nodes.length} nodos y ${input.edges?.length ?? 0} relaciones.`,
    );
    await this.prisma.client.aiRequest.create({
      data: {
        workspaceId: map.workspaceId,
        mapId,
        userId,
        requestType: 'summarize_map',
        status: 'succeeded',
        provider: this.config.geminiApiKey ? 'gemini' : 'local-fallback',
        model: this.config.qaModel,
        latencyMs: Date.now() - startedAt,
        completedAt: new Date(),
      },
    });
    return {
      summary,
      nodeCount: input.nodes.length,
      edgeCount: input.edges?.length ?? 0,
    };
  }

  async listConversations(userId: string, mapId: string) {
    await this.access.mapPermission(userId, mapId);
    return this.prisma.client.aiConversation.findMany({
      where: { mapId, userId },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async getConversation(userId: string, mapId: string, conversationId: string) {
    await this.access.mapPermission(userId, mapId);
    const conversation = await this.prisma.client.aiConversation.findFirst({
      where: { id: conversationId, mapId, userId },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
    if (!conversation)
      throw new DomainError(
        'AI_CONVERSATION_NOT_FOUND',
        'Conversacion no encontrada.',
        404,
      );
    return conversation;
  }

  private async generateGeminiText(
    model: string,
    prompt: string,
    options: {
      responseMimeType?: 'application/json';
      temperature?: number;
    } = {},
  ) {
    if (!this.config.geminiApiKey) {
      throw new DomainError(
        'AI_PROVIDER_NOT_CONFIGURED',
        'GEMINI_API_KEY no esta configurado.',
        503,
      );
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${this.config.geminiApiKey}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          temperature: options.temperature ?? 0.4,
          ...(options.responseMimeType
            ? { responseMimeType: options.responseMimeType }
            : {}),
        },
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      this.throwGeminiError(response.status, body);
    }

    const body = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = body.candidates?.[0]?.content?.parts
      ?.map((part) => part.text)
      .filter(Boolean)
      .join('\n')
      .trim();

    if (!text) {
      throw new DomainError(
        'AI_EMPTY_RESPONSE',
        'Gemini devolvio una respuesta vacia.',
        503,
      );
    }

    return text;
  }

  private async generateGeminiTextOrFallback(
    model: string,
    prompt: string,
    options: { responseMimeType?: 'application/json'; temperature?: number },
    fallback: () => string,
  ) {
    try {
      return await this.generateGeminiText(model, prompt, options);
    } catch (error) {
      if (
        this.config.aiFallbackEnabled &&
        error instanceof DomainError &&
        (error.code === 'AI_QUOTA_EXCEEDED' ||
          error.code === 'AI_PROVIDER_NOT_CONFIGURED' ||
          error.statusCode === 429)
      ) {
        return fallback();
      }

      throw error;
    }
  }

  private getRootTopic(rootTopic?: string, mapTitle?: string | null) {
    const topic = rootTopic?.trim() || mapTitle?.trim();

    if (!topic) {
      throw new DomainError(
        'AI_TOPIC_REQUIRED',
        'No puedo usar IA porque el mapa no tiene un tema principal definido en el nodo raiz.',
        422,
      );
    }

    return topic.slice(0, 160);
  }

  private async assertWithinMindMapTopic(
    model: string,
    rootTopic: string,
    userRequest: string,
    action: string,
  ) {
    if (!this.config.geminiApiKey && this.config.aiFallbackEnabled) {
      return;
    }
    const verdict = await this.generateGeminiText(
      model,
      [
        'Clasifica si una peticion de usuario pertenece al tema principal de un mapa mental educativo.',
        'Devuelve SOLO JSON valido con el formato {"inScope":true|false,"reason":"..."}',
        'Considera dentro de tema: definiciones, causas, consecuencias, ejemplos, personajes, fechas, procesos, comparaciones y subtemas directamente relacionados.',
        'Considera fuera de tema: preguntas generales, bromas, tareas no relacionadas, otros cursos o temas que no conectan con el tema principal.',
        `Tema principal: ${rootTopic}`,
        `Accion solicitada: ${action}`,
        `Peticion del usuario: ${userRequest}`,
      ].join('\n'),
      { responseMimeType: 'application/json', temperature: 0 },
    );
    const inScope = this.parseScopeVerdict(verdict);

    if (!inScope) {
      throw new DomainError(
        'AI_OUT_OF_SCOPE',
        `No puedo ${action} sobre eso porque no tiene relacion con el tema tratado en el canvas: ${rootTopic}.`,
        422,
        { rootTopic },
      );
    }
  }

  private parseScopeVerdict(text: string) {
    try {
      const normalized = text
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```$/i, '');
      const parsed = JSON.parse(normalized) as { inScope?: unknown };
      return parsed.inScope === true;
    } catch {
      return false;
    }
  }

  private throwGeminiError(status: number, body: string): never {
    let providerMessage = body;

    try {
      const parsed = JSON.parse(body) as {
        error?: { message?: string; status?: string };
      };
      providerMessage = parsed.error?.message ?? body;
    } catch {
      providerMessage = body;
    }

    if (status === 429) {
      throw new DomainError(
        'AI_QUOTA_EXCEEDED',
        'Gemini alcanzo su limite de cuota o frecuencia. Intenta de nuevo en unos minutos o revisa el plan/cuota del proyecto.',
        429,
        { provider: 'gemini', providerMessage: providerMessage.slice(0, 500) },
      );
    }

    throw new DomainError(
      'AI_PROVIDER_FAILED',
      `Gemini no pudo completar la solicitud. HTTP ${status}.`,
      status >= 400 && status < 500 ? 502 : 503,
      { provider: 'gemini', providerMessage: providerMessage.slice(0, 500) },
    );
  }

  private buildFallbackSuggestions(
    prompt: string | undefined,
    parentNodeId: string,
    maxSuggestions: number,
  ) {
    const topic = prompt?.trim() || 'el tema central';
    const base = [
      {
        label: 'Concepto clave',
        description: `Identifica una idea fundamental relacionada con ${topic}.`,
        reason: 'Fallback local por cuota temporal de Gemini.',
        parentNodeId,
      },
      {
        label: 'Ejemplo aplicado',
        description: `Agrega un ejemplo concreto para explicar ${topic}.`,
        reason: 'Fallback local por cuota temporal de Gemini.',
        parentNodeId,
      },
      {
        label: 'Pregunta guia',
        description: `Formula una pregunta que ayude a explorar ${topic}.`,
        reason: 'Fallback local por cuota temporal de Gemini.',
        parentNodeId,
      },
      {
        label: 'Relacion causa-efecto',
        description: `Describe una causa o consecuencia importante de ${topic}.`,
        reason: 'Fallback local por cuota temporal de Gemini.',
        parentNodeId,
      },
    ].slice(0, maxSuggestions);

    return JSON.stringify({ suggestions: base });
  }

  private parseSuggestions(
    text: string,
    parentNodeId: string,
    maxSuggestions: number,
  ) {
    try {
      const normalized = text
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```$/i, '');
      const parsed = JSON.parse(normalized) as {
        suggestions?: Array<{
          label?: unknown;
          description?: unknown;
          reason?: unknown;
          parentNodeId?: unknown;
        }>;
      };

      return (parsed.suggestions ?? [])
        .filter((item) => typeof item.label === 'string' && item.label.trim())
        .slice(0, maxSuggestions)
        .map((item) => ({
          label: String(item.label).trim().slice(0, 100),
          description:
            typeof item.description === 'string'
              ? item.description.trim().slice(0, 260)
              : undefined,
          reason:
            typeof item.reason === 'string'
              ? item.reason.trim().slice(0, 220)
              : 'Sugerencia generada con Gemini.',
          parentNodeId:
            typeof item.parentNodeId === 'string'
              ? item.parentNodeId
              : parentNodeId,
        }));
    } catch {
      return text
        .split('\n')
        .map((line) => line.replace(/^[-*\d.\s]+/, '').trim())
        .filter(Boolean)
        .slice(0, maxSuggestions)
        .map((label) => ({
          label: label.slice(0, 100),
          description: undefined,
          reason: 'Sugerencia generada con Gemini.',
          parentNodeId,
        }));
    }
  }
}
