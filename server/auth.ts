import { betterAuth } from "better-auth";
import { username } from "better-auth/plugins";
import { db } from "./db.js";
import { env } from "./env.js";

const trustedOrigins = Array.from(
  new Set([
    env.appOrigin,
    env.betterAuthUrl,
    ...(env.isProd
      ? []
      : [
          "http://localhost:5173",
          "http://127.0.0.1:5173",
          `http://localhost:${env.port}`,
          `http://127.0.0.1:${env.port}`,
        ]),
  ])
);

export const auth = betterAuth({
  database: db,
  secret: env.betterAuthSecret,
  baseURL: env.betterAuthUrl,
  trustedOrigins,
  logger: {
    disabled: true,
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 12,
    maxPasswordLength: 128,
    autoSignIn: true,
    requireEmailVerification: false,
  },
  plugins: [
    username({
      minUsernameLength: 3,
      maxUsernameLength: 30,
    }),
  ],
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 12,
    freshAge: 60 * 15,
    cookieCache: { enabled: false },
  },
  advanced: {
    useSecureCookies: env.forceHttps,
    cookiePrefix: "hv",
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "strict",
      secure: env.forceHttps,
      path: "/",
    },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 30,
  },
});

function createFreshAuthTables(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS "user" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "name" TEXT NOT NULL,
      "email" TEXT NOT NULL UNIQUE,
      "emailVerified" INTEGER NOT NULL DEFAULT 0,
      "image" TEXT,
      "createdAt" DATE NOT NULL DEFAULT (datetime('now')),
      "updatedAt" DATE NOT NULL DEFAULT (datetime('now')),
      "username" TEXT UNIQUE,
      "displayUsername" TEXT
    );

    CREATE TABLE IF NOT EXISTS "session" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "expiresAt" DATE NOT NULL,
      "token" TEXT NOT NULL UNIQUE,
      "createdAt" DATE NOT NULL DEFAULT (datetime('now')),
      "updatedAt" DATE NOT NULL DEFAULT (datetime('now')),
      "ipAddress" TEXT,
      "userAgent" TEXT,
      "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS "account" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "accountId" TEXT NOT NULL,
      "providerId" TEXT NOT NULL,
      "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
      "accessToken" TEXT,
      "refreshToken" TEXT,
      "idToken" TEXT,
      "accessTokenExpiresAt" DATE,
      "refreshTokenExpiresAt" DATE,
      "scope" TEXT,
      "password" TEXT,
      "createdAt" DATE NOT NULL DEFAULT (datetime('now')),
      "updatedAt" DATE NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS "verification" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "identifier" TEXT NOT NULL,
      "value" TEXT NOT NULL,
      "expiresAt" DATE NOT NULL,
      "createdAt" DATE DEFAULT (datetime('now')),
      "updatedAt" DATE DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS "idx_session_userId" ON "session" ("userId");
    CREATE INDEX IF NOT EXISTS "idx_session_token" ON "session" ("token");
    CREATE INDEX IF NOT EXISTS "idx_account_userId" ON "account" ("userId");
    CREATE INDEX IF NOT EXISTS "idx_verification_identifier" ON "verification" ("identifier");
  `);
}

function ensureSingleUserTrigger(): void {
  db.exec(`
    CREATE TRIGGER IF NOT EXISTS trg_single_user_only
    BEFORE INSERT ON "user"
    WHEN (SELECT COUNT(*) FROM "user") >= 1
    BEGIN
      SELECT RAISE(ABORT, 'SINGLE_USER_LIMIT_REACHED');
    END;
  `);
}

export async function ensureAuthSchema(): Promise<void> {
  const candidates = ["better-auth/db/migration", "better-auth/db"];
  let initialized = false;

  for (const specifier of candidates) {
    try {
      const mod = (await import(specifier)) as {
        getMigrations?: (options: typeof auth.options) => Promise<{
          toBeCreated: unknown[];
          toBeAdded: unknown[];
          runMigrations: () => Promise<void>;
        }>;
      };
      if (typeof mod.getMigrations === "function") {
        const { toBeCreated, toBeAdded, runMigrations } = await mod.getMigrations(auth.options);
        if (toBeCreated.length > 0 || toBeAdded.length > 0) {
          await runMigrations();
        }
        initialized = true;
        break;
      }
    } catch {
      void 0;
    }
  }

  if (!initialized) {
    createFreshAuthTables();
  }

  ensureSingleUserTrigger();
}

export function getUserCount(): number {
  const row = db.prepare(`SELECT COUNT(*) AS count FROM "user"`).get() as { count: number };
  return row?.count ?? 0;
}

export function getSingleOwner():
  | { id: string; email: string; name: string; username: string | null }
  | undefined {
  return db
    .prepare(`SELECT id, email, name, username FROM "user" ORDER BY rowid ASC LIMIT 1`)
    .get() as { id: string; email: string; name: string; username: string | null } | undefined;
}
