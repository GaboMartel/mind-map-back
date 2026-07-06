import { Injectable } from '@nestjs/common';

@Injectable()
export class AppConfigService {
  private readonly supabaseUrl = process.env.SUPABASE_URL;

  get nodeEnv() {
    return process.env.NODE_ENV ?? 'development';
  }

  get isDevelopment() {
    return this.nodeEnv === 'development';
  }

  get liveblocksSecretKey() {
    return process.env.LIVEBLOCKS_SECRET_KEY;
  }

  get databaseUrl() {
    return process.env.DATABASE_URL;
  }

  get directUrl() {
    return process.env.DIRECT_URL;
  }

  get supabaseProjectUrl() {
    return this.supabaseUrl;
  }

  get supabasePublishableKey() {
    return (
      process.env.SUPABASE_ANON_KEY ?? process.env.SUPABASE_PUBLISHABLE_KEY
    );
  }

  get supabaseSecretKey() {
    return (
      process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY
    );
  }

  get supabaseJwtIssuer() {
    return process.env.SUPABASE_JWT_ISSUER;
  }

  get supabaseJwksUrl() {
    return process.env.SUPABASE_JWKS_URL;
  }

  get supabaseJwtSecret() {
    return process.env.SUPABASE_JWT_SECRET;
  }

  get openAiApiKey() {
    return process.env.OPENAI_API_KEY;
  }

  get geminiApiKey() {
    return process.env.GEMINI_API_KEY;
  }

  get suggestionModel() {
    return (
      process.env.GEMINI_SUGGESTION_MODEL ??
      process.env.GEMINI_MODEL ??
      'gemini-2.0-flash'
    );
  }

  get qaModel() {
    return (
      process.env.GEMINI_QA_MODEL ??
      process.env.GEMINI_MODEL ??
      'gemini-2.0-flash'
    );
  }

  get maxAiSuggestionsPerRequest() {
    return Number(process.env.MAX_AI_SUGGESTIONS_PER_REQUEST ?? 4);
  }

  get maxAiQuestionLength() {
    return Number(process.env.MAX_AI_QUESTION_LENGTH ?? 1000);
  }

  get aiFallbackEnabled() {
    return process.env.AI_FALLBACK_ENABLED !== 'false';
  }

  getDiagnostics() {
    const required = [
      ['DATABASE_URL', this.databaseUrl],
      ['DIRECT_URL', this.directUrl],
      ['SUPABASE_URL', this.supabaseProjectUrl],
      [
        'SUPABASE_PUBLISHABLE_KEY or SUPABASE_ANON_KEY',
        this.supabasePublishableKey,
      ],
      [
        'SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY',
        this.supabaseSecretKey,
      ],
      ['SUPABASE_JWT_ISSUER', this.supabaseJwtIssuer],
      ['SUPABASE_JWKS_URL', this.supabaseJwksUrl],
      [
        'SUPABASE_JWT_SECRET or JWKS-backed RS256/ES256 access tokens',
        this.supabaseJwksUrl || this.supabaseJwtSecret,
      ],
      ['LIVEBLOCKS_SECRET_KEY', this.liveblocksSecretKey],
      ['GEMINI_API_KEY', this.geminiApiKey],
    ] as const;

    const missing = required
      .filter(([, value]) => !value)
      .map(([name]) => name);

    const warnings = [
      ...this.checkSupabaseConsistency(),
      ...this.checkDatabaseUrlConsistency(),
      ...this.checkLegacyNames(),
    ];

    return {
      status:
        missing.length === 0 && warnings.length === 0 ? 'ok' : 'attention',
      missing,
      warnings,
      configured: {
        databaseUrl: Boolean(this.databaseUrl),
        directUrl: Boolean(this.directUrl),
        supabaseUrl: Boolean(this.supabaseProjectUrl),
        supabasePublishableKey: Boolean(this.supabasePublishableKey),
        supabaseSecretKey: Boolean(this.supabaseSecretKey),
        supabaseJwtIssuer: Boolean(this.supabaseJwtIssuer),
        supabaseJwksUrl: Boolean(this.supabaseJwksUrl),
        supabaseJwtSecret: Boolean(this.supabaseJwtSecret),
        liveblocksSecretKey: Boolean(this.liveblocksSecretKey),
        geminiApiKey: Boolean(this.geminiApiKey),
        geminiSuggestionModel: this.suggestionModel,
        geminiQaModel: this.qaModel,
        aiFallbackEnabled: this.aiFallbackEnabled,
        openAiApiKey: Boolean(this.openAiApiKey),
      },
    };
  }

  private checkSupabaseConsistency() {
    const warnings: string[] = [];
    const projectRef = this.extractSupabaseProjectRef(this.supabaseProjectUrl);
    const issuerRef = this.extractSupabaseProjectRef(this.supabaseJwtIssuer);
    const jwksRef = this.extractSupabaseProjectRef(this.supabaseJwksUrl);

    if (projectRef && issuerRef && projectRef !== issuerRef) {
      warnings.push(
        'SUPABASE_JWT_ISSUER apunta a un proyecto distinto a SUPABASE_URL.',
      );
    }

    if (projectRef && jwksRef && projectRef !== jwksRef) {
      warnings.push(
        'SUPABASE_JWKS_URL apunta a un proyecto distinto a SUPABASE_URL.',
      );
    }

    return warnings;
  }

  private checkDatabaseUrlConsistency() {
    const warnings: string[] = [];
    const projectRef = this.extractSupabaseProjectRef(this.supabaseProjectUrl);
    const databaseText = `${this.databaseUrl ?? ''} ${this.directUrl ?? ''}`;

    if (projectRef && !databaseText.includes(projectRef)) {
      warnings.push(
        'DATABASE_URL o DIRECT_URL no parecen pertenecer al mismo proyecto que SUPABASE_URL.',
      );
    }

    if (this.directUrl?.includes('pooler.supabase.com')) {
      warnings.push(
        'DIRECT_URL esta usando pooler; para migraciones Prisma normalmente debe ser conexion directa.',
      );
    }

    return warnings;
  }

  private checkLegacyNames() {
    const warnings: string[] = [];

    if (
      process.env.SUPABASE_PUBLISHABLE_KEY &&
      !process.env.SUPABASE_ANON_KEY
    ) {
      warnings.push(
        'Usando SUPABASE_PUBLISHABLE_KEY como alias de SUPABASE_ANON_KEY.',
      );
    }

    if (
      process.env.SUPABASE_SECRET_KEY &&
      !process.env.SUPABASE_SERVICE_ROLE_KEY
    ) {
      warnings.push(
        'Usando SUPABASE_SECRET_KEY como alias de SUPABASE_SERVICE_ROLE_KEY.',
      );
    }

    return warnings;
  }

  private extractSupabaseProjectRef(value?: string) {
    if (!value) {
      return undefined;
    }

    const match = value.match(/https:\/\/([^.]+)\.supabase\.co/);
    return match?.[1];
  }
}
