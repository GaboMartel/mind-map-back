const { existsSync, readFileSync } = require('fs');
const { Liveblocks } = require('@liveblocks/node');
const { resolve } = require('path');
const { PrismaClient } = require('@prisma/client');

loadEnv();

const checks = [
  checkDatabase,
  checkSupabaseJwks,
  checkOpenAi,
  checkLiveblocks,
  checkLiveblocksAuth,
];

main().catch((error) => {
  console.error('CHECKS_FAILED', error.message);
  process.exit(1);
});

async function main() {
  let failed = false;

  for (const check of checks) {
    const result = await check();
    const status = result.ok ? 'OK' : 'FAIL';
    console.log(`${status} ${result.name}: ${result.message}`);

    if (!result.ok) {
      failed = true;
    }
  }

  if (failed) {
    process.exitCode = 1;
  }
}

async function checkDatabase() {
  const prisma = new PrismaClient();

  try {
    await prisma.$queryRawUnsafe('select 1 as ok');
    return ok('database', 'Postgres respondio a una consulta minima.');
  } catch (error) {
    return fail('database', compactError(error));
  } finally {
    await prisma.$disconnect();
  }
}

async function checkSupabaseJwks() {
  const url = process.env.SUPABASE_JWKS_URL;
  const derivedUrl = process.env.SUPABASE_URL
    ? `${process.env.SUPABASE_URL}/auth/v1/.well-known/jwks.json`
    : undefined;

  if (!url) {
    return fail('supabase-jwks', 'SUPABASE_JWKS_URL no esta configurado.');
  }

  const configured = await fetchJwks(url);

  if (configured.ok) {
    return configured;
  }

  if (derivedUrl && derivedUrl !== url) {
    const derived = await fetchJwks(derivedUrl);

    if (derived.ok) {
      return fail(
        'supabase-jwks',
        `SUPABASE_JWKS_URL falla (${configured.message}), pero el JWKS derivado de SUPABASE_URL funciona.`,
      );
    }
  }

  return configured;
}

async function fetchJwks(url) {
  try {
    const response = await fetch(url);
    const body = await response.json().catch(() => ({}));

    if (!response.ok) {
      return fail('supabase-jwks', `HTTP ${response.status}`);
    }

    if (!Array.isArray(body.keys)) {
      return fail('supabase-jwks', 'La respuesta no contiene keys JWKS.');
    }

    return ok('supabase-jwks', `JWKS disponible con ${body.keys.length} key(s).`);
  } catch (error) {
    return fail('supabase-jwks', compactError(error));
  }
}

async function checkOpenAi() {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    return fail('openai', 'OPENAI_API_KEY no esta configurado.');
  }

  try {
    const response = await fetch('https://api.openai.com/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    if (!response.ok) {
      return fail('openai', `HTTP ${response.status}`);
    }

    return ok('openai', 'API key aceptada por /v1/models.');
  } catch (error) {
    return fail('openai', compactError(error));
  }
}

async function checkLiveblocks() {
  const secret = process.env.LIVEBLOCKS_SECRET_KEY;

  if (!secret) {
    return fail('liveblocks', 'LIVEBLOCKS_SECRET_KEY no esta configurado.');
  }

  try {
    const response = await fetch('https://api.liveblocks.io/v2/rooms?limit=1', {
      headers: { Authorization: `Bearer ${secret}` },
    });

    if (!response.ok) {
      return fail('liveblocks', `HTTP ${response.status}`);
    }

    return ok('liveblocks', 'Secret key aceptada por rooms API.');
  } catch (error) {
    return fail('liveblocks', compactError(error));
  }
}

async function checkLiveblocksAuth() {
  const secret = process.env.LIVEBLOCKS_SECRET_KEY;

  if (!secret) {
    return fail('liveblocks-auth', 'LIVEBLOCKS_SECRET_KEY no esta configurado.');
  }

  const prisma = new PrismaClient();
  const liveblocks = new Liveblocks({ secret });

  try {
    const map = await prisma.mindMap.findFirst({
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        workspaceId: true,
        ownerId: true,
        liveblocksRoomId: true,
      },
    });

    if (!map) {
      return fail('liveblocks-auth', 'No hay mapas en Postgres para probar room/token.');
    }

    await liveblocks.getOrCreateRoom(map.liveblocksRoomId, {
      defaultAccesses: [],
      usersAccesses: {
        [map.ownerId]: ['room:write'],
      },
      metadata: {
        mapId: map.id,
        workspaceId: map.workspaceId,
      },
    });

    const session = liveblocks.prepareSession(map.ownerId);
    const auth = await session.allow(map.liveblocksRoomId, session.FULL_ACCESS).authorize();

    if (auth.status !== 200) {
      return fail('liveblocks-auth', `authorize HTTP ${auth.status}`);
    }

    return ok('liveblocks-auth', 'Room y access token reales funcionan.');
  } catch (error) {
    return fail('liveblocks-auth', compactError(error));
  } finally {
    await prisma.$disconnect();
  }
}

function ok(name, message) {
  return { name, message, ok: true };
}

function fail(name, message) {
  return { name, message, ok: false };
}

function compactError(error) {
  const message = error && error.message ? error.message : String(error);
  return message.split('\n')[0];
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
