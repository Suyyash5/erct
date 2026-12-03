import { PrismaD1 } from "@prisma/adapter-d1";
import { PrismaClient } from "@prisma/client";
import { getCloudflareContext } from "@opennextjs/cloudflare";

type D1Database = ConstructorParameters<typeof PrismaD1>[0];

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const requestClients = new WeakMap<object, PrismaClient>();

function isWorkerdRuntime(): boolean {
  return (
    typeof (globalThis as { WebSocketPair?: unknown }).WebSocketPair !== "undefined" ||
    (typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers")
  );
}

function getWorkerContext(): {
  ctx?: object;
  env?: { DB?: D1Database; erct_db?: D1Database };
} | null {
  try {
    return getCloudflareContext({ async: false }) as unknown as {
      ctx?: object;
      env?: { DB?: D1Database; erct_db?: D1Database };
    };
  } catch {
    return null;
  }
}

export function getPrismaClient(): PrismaClient {
  const cfCtx = getWorkerContext();
  const d1 = cfCtx?.env?.DB ?? cfCtx?.env?.erct_db;

  if (cfCtx && d1) {
    // Reuse within the same Worker request context, never across requests.
    const cached = requestClients.get(cfCtx);
    if (cached) {
      return cached;
    }
    const client = new PrismaClient({
      adapter: new PrismaD1(d1),
      log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    });
    requestClients.set(cfCtx, client);
    return client;
  }

  if (isWorkerdRuntime()) {
    throw new Error(
      "Cloudflare D1 binding ('DB' or 'erct_db') is missing. Create a D1 database and add it to d1_databases in wrangler.jsonc."
    );
  }

  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = new PrismaClient({
      log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    });
  }
  return globalForPrisma.prisma;
}

export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getPrismaClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
