import crypto from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { fromNodeHeaders } from "better-auth/node";
import { auth, getSingleOwner, getUserCount } from "../auth.js";
import { db } from "../db.js";
import { env } from "../env.js";
import { logError, logWarn } from "../logger.js";
import { getStatements } from "../queries.js";
import { maskIpAddress } from "../sanitize.js";
import {
  appendSetCookie,
  authRateLimiter,
  ensureCsrfCookie,
  getClientIp,
  issueCsrfCookie,
  readJsonBody,
  sendError,
  sendJson,
} from "../security.js";
import { loginSchema, setupSchema, zodToFieldErrors } from "../validation.js";

function extractSetCookies(source: Response): string[] {
  if (typeof source.headers.getSetCookie === "function") {
    return source.headers.getSetCookie();
  }
  const combined = source.headers.get("set-cookie");
  return combined ? [combined] : [];
}

function forwardAuthCookies(cookies: string[], res: ServerResponse): void {
  for (const cookie of cookies) {
    appendSetCookie(res, cookie);
  }
}

function clearAuthCookiesFallback(res: ServerResponse): void {
  const names = [
    "hv.session_token",
    "__Secure-hv.session_token",
    "hv.session_data",
    "__Secure-hv.session_data",
  ];
  for (const name of names) {
    const parts = [`${name}=`, "Path=/", "HttpOnly", "SameSite=Strict", "Max-Age=0"];
    if (env.forceHttps || name.startsWith("__Secure-")) {
      parts.push("Secure");
    }
    appendSetCookie(res, parts.join("; "));
  }
}

function hasSessionCookie(cookies: string[]): boolean {
  return cookies.some((c) => /session_token=/i.test(c));
}

function safeLowerEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a.toLowerCase()).digest();
  const hashB = crypto.createHash("sha256").update(b.toLowerCase()).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function isSingleUserLimitError(err: unknown): boolean {
  if (!err) return false;
  const text = err instanceof Error ? err.message : String(err);
  return text.includes("SINGLE_USER_LIMIT_REACHED");
}

function parseTimestampMs(raw: string | number): number {
  if (typeof raw === "number") {
    return raw < 10_000_000_000 ? raw * 1000 : raw;
  }
  const trimmed = String(raw).trim();
  const numeric = Number(trimmed);
  if (!Number.isNaN(numeric) && numeric > 1_000_000_000) {
    return numeric < 10_000_000_000 ? numeric * 1000 : numeric;
  }
  const isoCandidate = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)
    ? `${trimmed.replace(" ", "T")}Z`
    : trimmed;
  return Date.parse(isoCandidate);
}

function toPublicUser(owner: {
  email: string;
  name: string;
  username: string | null;
}, fallbackUsername?: string) {
  return {
    username: owner.username || fallbackUsername || "",
    email: owner.email,
    name: owner.name,
  };
}

export interface SessionContext {
  user: {
    id: string;
    email: string;
    name: string;
    username: string | null;
  };
  sessionId: string;
}

export async function requireSession(
  req: IncomingMessage,
  res: ServerResponse
): Promise<SessionContext | null> {
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });
    if (!session?.user || !session?.session) {
      sendError(res, 401, "UNAUTHORIZED", "Please sign in to continue.");
      return null;
    }

    const owner = getSingleOwner();
    if (!owner || owner.id !== session.user.id) {
      sendError(res, 401, "UNAUTHORIZED", "Session is no longer valid.");
      return null;
    }

    return {
      user: owner,
      sessionId: session.session.id,
    };
  } catch (err) {
    logError("auth_session_verify_failed", err);
    sendError(res, 401, "UNAUTHORIZED", "Please sign in to continue.");
    return null;
  }
}

let setupInFlight = false;

export async function handleAuthRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string
): Promise<boolean> {
  const method = req.method || "GET";

  if (pathname === "/api/csrf" && method === "GET") {
    const token = ensureCsrfCookie(req, res);
    sendJson(res, 200, { csrfToken: token });
    return true;
  }

  if (pathname === "/api/me" && method === "GET") {
    ensureCsrfCookie(req, res);
    const needsSetup = getUserCount() === 0;
    if (needsSetup) {
      sendJson(res, 200, { needsSetup: true, authenticated: false, user: null });
      return true;
    }

    try {
      const session = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
      });
      if (!session?.user) {
        sendJson(res, 200, { needsSetup: false, authenticated: false, user: null });
        return true;
      }

      const owner = getSingleOwner();
      const valid = Boolean(owner && owner.id === session.user.id);
      sendJson(res, 200, {
        needsSetup: false,
        authenticated: valid,
        user: valid && owner ? toPublicUser(owner) : null,
      });
    } catch (err) {
      logError("auth_me_failed", err);
      sendJson(res, 200, { needsSetup: false, authenticated: false, user: null });
    }
    return true;
  }

  if (pathname === "/api/setup" && method === "POST") {
    const ip = getClientIp(req);
    const limit = authRateLimiter.check(`setup:${ip}`);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSec));
      sendError(res, 429, "RATE_LIMITED", "Too many setup attempts. Try again later.");
      return true;
    }

    if (setupInFlight || getUserCount() > 0) {
      sendError(res, 403, "SETUP_LOCKED", "Owner account is already configured. Please sign in.");
      return true;
    }

    const parsed = setupSchema.safeParse(await readJsonBody(req));
    if (!parsed.success) {
      const fields = zodToFieldErrors(parsed.error);
      sendError(
        res,
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid input",
        fields
      );
      return true;
    }

    if (setupInFlight) {
      sendError(res, 409, "SETUP_BUSY", "Owner setup is in progress. Wait a moment and sign in.");
      return true;
    }
    setupInFlight = true;
    try {
      if (getUserCount() > 0) {
        sendError(res, 403, "SETUP_LOCKED", "Owner account is already configured. Please sign in.");
        return true;
      }

      const { username, email, password, name } = parsed.data;
      const normalizedUsername = username.toLowerCase();
      const headers = fromNodeHeaders(req.headers);

      let authRes: Response;
      try {
        authRes = await auth.api.signUpEmail({
          body: {
            email,
            password,
            name: name || username,
            username: normalizedUsername,
          },
          headers,
          asResponse: true,
        });
      } catch (err) {
        if (isSingleUserLimitError(err) || getUserCount() > 0) {
          sendError(res, 403, "SETUP_LOCKED", "Owner account is already configured. Please sign in.");
          return true;
        }
        logWarn("setup_signup_failed", err);
        sendError(res, 400, "SETUP_FAILED", "Could not create owner account.");
        return true;
      }

      if (!authRes.ok) {
        if (getUserCount() > 0) {
          sendError(res, 403, "SETUP_LOCKED", "Owner account is already configured. Please sign in.");
          return true;
        }
        sendError(res, 400, "SETUP_FAILED", "Could not create owner account.");
        return true;
      }

      let cookies = extractSetCookies(authRes);
      const createdPayload = (await authRes.json().catch(() => ({}))) as {
        user?: { id: string };
      };

      const owner = getSingleOwner();
      const ownerId = createdPayload.user?.id || owner?.id;
      if (ownerId) {
        const stmts = getStatements();
        stmts.ensureDefaultGoals.run(ownerId);
        stmts.ensureDefaultSettings.run(ownerId);
        if (owner && !owner.username) {
          db.prepare(`UPDATE "user" SET username = ?, displayUsername = ? WHERE id = ?`).run(
            normalizedUsername,
            username,
            owner.id
          );
        }
      }

      let sessionCreated = hasSessionCookie(cookies);
      if (!sessionCreated && owner) {
        try {
          const signInRes = await auth.api.signInEmail({
            body: {
              email: owner.email,
              password,
              rememberMe: true,
            },
            headers,
            asResponse: true,
          });
          if (signInRes.ok) {
            const signInCookies = extractSetCookies(signInRes);
            if (hasSessionCookie(signInCookies)) {
              cookies = signInCookies;
              sessionCreated = true;
            }
          }
        } catch (err) {
          logWarn("setup_auto_signin_failed", err);
        }
      }

      authRateLimiter.reset(`setup:${ip}`);
      forwardAuthCookies(cookies, res);
      const csrfToken = issueCsrfCookie(res);

      const finalOwner = getSingleOwner();
      sendJson(res, 201, {
        ok: true,
        sessionCreated,
        csrfToken,
        user: finalOwner ? toPublicUser(finalOwner, normalizedUsername) : null,
      });
      return true;
    } finally {
      setupInFlight = false;
    }
  }

  if (pathname === "/api/login" && method === "POST") {
    const ip = getClientIp(req);
    const limit = authRateLimiter.check(`login:${ip}`);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSec));
      sendError(res, 429, "RATE_LIMITED", "Too many failed attempts. Locked for 15 minutes.");
      return true;
    }

    const owner = getSingleOwner();
    if (!owner) {
      sendError(res, 409, "SETUP_REQUIRED", "Complete initial owner setup first.");
      return true;
    }

    const parsed = loginSchema.safeParse(await readJsonBody(req));
    if (!parsed.success) {
      sendError(
        res,
        400,
        "VALIDATION_ERROR",
        "Username, email, and password are all required.",
        zodToFieldErrors(parsed.error)
      );
      return true;
    }

    const { username, email, password } = parsed.data;
    const emailMatches = safeLowerEqual(owner.email, email);
    const usernameMatches = Boolean(owner.username && safeLowerEqual(owner.username, username));

    if (!emailMatches || !usernameMatches) {
      await new Promise((r) => setTimeout(r, 180 + crypto.randomInt(0, 70)));
      sendError(res, 401, "INVALID_CREDENTIALS", "Invalid username, email, or password.");
      return true;
    }

    let authRes: Response;
    try {
      authRes = await auth.api.signInEmail({
        body: {
          email: owner.email,
          password,
          rememberMe: true,
        },
        headers: fromNodeHeaders(req.headers),
        asResponse: true,
      });
    } catch {
      await new Promise((r) => setTimeout(r, 120 + crypto.randomInt(0, 50)));
      sendError(res, 401, "INVALID_CREDENTIALS", "Invalid username, email, or password.");
      return true;
    }

    if (!authRes.ok) {
      await new Promise((r) => setTimeout(r, 120 + crypto.randomInt(0, 50)));
      sendError(res, 401, "INVALID_CREDENTIALS", "Invalid username, email, or password.");
      return true;
    }

    const cookies = extractSetCookies(authRes);
    authRateLimiter.reset(`login:${ip}`);
    forwardAuthCookies(cookies, res);
    const csrfToken = issueCsrfCookie(res);

    sendJson(res, 200, {
      ok: true,
      csrfToken,
      user: toPublicUser(owner, username.toLowerCase()),
    });
    return true;
  }

  if (pathname === "/api/logout" && method === "POST") {
    try {
      const authRes = await auth.api.signOut({
        headers: fromNodeHeaders(req.headers),
        asResponse: true,
      });
      const cookies = extractSetCookies(authRes);
      if (cookies.length > 0) {
        forwardAuthCookies(cookies, res);
      } else {
        clearAuthCookiesFallback(res);
      }
    } catch {
      clearAuthCookiesFallback(res);
    }
    const csrfToken = issueCsrfCookie(res);
    sendJson(res, 200, { ok: true, csrfToken });
    return true;
  }

  if (pathname === "/api/sessions" && method === "GET") {
    const ctx = await requireSession(req, res);
    if (!ctx) return true;

    const rows = db
      .prepare(
        `SELECT id, ipAddress, userAgent, createdAt, expiresAt
         FROM "session"
         WHERE userId = ?`
      )
      .all(ctx.user.id) as Array<{
      id: string;
      ipAddress: string | null;
      userAgent: string | null;
      createdAt: string | number;
      expiresAt: string | number;
    }>;

    const nowMs = Date.now();
    const active = rows
      .filter((r) => {
        const exp = parseTimestampMs(r.expiresAt);
        return Number.isNaN(exp) || exp > nowMs;
      })
      .sort((a, b) => {
        const tb = parseTimestampMs(b.createdAt);
        const ta = parseTimestampMs(a.createdAt);
        return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta);
      });

    sendJson(res, 200, {
      sessions: active.map((r) => ({
        id: r.id,
        current: r.id === ctx.sessionId,
        ip: maskIpAddress(r.ipAddress),
        userAgent: (r.userAgent || "Unknown device").slice(0, 120),
        createdAt: String(r.createdAt),
        expiresAt: String(r.expiresAt),
      })),
    });
    return true;
  }

  if (pathname === "/api/sessions/revoke-others" && method === "POST") {
    const ctx = await requireSession(req, res);
    if (!ctx) return true;

    const result = db
      .prepare(`DELETE FROM "session" WHERE userId = ? AND id != ?`)
      .run(ctx.user.id, ctx.sessionId);

    sendJson(res, 200, { ok: true, revoked: result.changes });
    return true;
  }

  const sessionDelMatch = pathname.match(/^\/api\/sessions\/([^/]+)$/);
  if (sessionDelMatch && method === "DELETE") {
    const ctx = await requireSession(req, res);
    if (!ctx) return true;

    let targetId: string;
    try {
      targetId = decodeURIComponent(sessionDelMatch[1]);
    } catch {
      sendError(res, 400, "INVALID_ID", "Invalid session ID.");
      return true;
    }

    if (!targetId || targetId.length > 128 || targetId === "revoke-others") {
      sendError(res, 400, "INVALID_ID", "Invalid session ID.");
      return true;
    }
    if (targetId === ctx.sessionId) {
      sendError(res, 400, "CURRENT_SESSION", "Use Sign Out to end your current session.");
      return true;
    }

    const result = db
      .prepare(`DELETE FROM "session" WHERE userId = ? AND id = ?`)
      .run(ctx.user.id, targetId);

    if (result.changes === 0) {
      sendError(res, 404, "NOT_FOUND", "Session not found.");
      return true;
    }

    sendJson(res, 200, { ok: true });
    return true;
  }

  return false;
}
