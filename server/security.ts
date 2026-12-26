import crypto from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { env } from "./env.js";
import { safeJsonParse } from "./sanitize.js";

export const CSRF_COOKIE_NAME = env.forceHttps ? "__Host-hv_csrf" : "hv_csrf";
export const CSRF_HEADER_NAME = "x-csrf-token";

const MAX_COOKIE_HEADER_BYTES = 8192;
const MAX_COOKIE_PAIRS = 48;
const MAX_JSON_BYTES = 32 * 1024;

const ALLOWED_ORIGINS = new Set<string>([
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
]);

export function parseCookies(req: IncomingMessage): Record<string, string> {
  const header = req.headers.cookie;
  const out: Record<string, string> = Object.create(null);
  if (!header || header.length > MAX_COOKIE_HEADER_BYTES) return out;

  const parts = header.split(";");
  const limit = Math.min(parts.length, MAX_COOKIE_PAIRS);
  for (let i = 0; i < limit; i++) {
    const part = parts[i];
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function appendSetCookie(res: ServerResponse, cookieValue: string): void {
  const existing = res.getHeader("Set-Cookie");
  if (!existing) {
    res.setHeader("Set-Cookie", [cookieValue]);
  } else if (Array.isArray(existing)) {
    res.setHeader("Set-Cookie", [...existing.map(String), cookieValue]);
  } else {
    res.setHeader("Set-Cookie", [String(existing), cookieValue]);
  }
}

export function generateCsrfToken(): string {
  const nonce = crypto.randomBytes(24).toString("base64url");
  const sig = crypto
    .createHmac("sha256", env.csrfSecret)
    .update(nonce)
    .digest("base64url");
  return `${nonce}.${sig}`;
}

export function isValidSignedCsrfToken(token: string): boolean {
  if (!token || token.length > 160) return false;
  const dot = token.indexOf(".");
  if (dot <= 10 || dot !== token.lastIndexOf(".")) return false;

  const nonce = token.slice(0, dot);
  const providedSig = token.slice(dot + 1);
  const expectedSig = crypto
    .createHmac("sha256", env.csrfSecret)
    .update(nonce)
    .digest("base64url");

  const bufA = Buffer.from(providedSig, "utf-8");
  const bufB = Buffer.from(expectedSig, "utf-8");
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

export function issueCsrfCookie(res: ServerResponse): string {
  const token = generateCsrfToken();
  const parts = [
    `${CSRF_COOKIE_NAME}=${token}`,
    "Path=/",
    "SameSite=Strict",
    `Max-Age=${60 * 60 * 24 * 7}`,
  ];
  if (env.forceHttps) {
    parts.push("Secure");
  }
  appendSetCookie(res, parts.join("; "));
  return token;
}

export function ensureCsrfCookie(req: IncomingMessage, res: ServerResponse): string {
  const cookies = parseCookies(req);
  const existing = cookies[CSRF_COOKIE_NAME];
  if (existing && isValidSignedCsrfToken(existing)) {
    return existing;
  }
  return issueCsrfCookie(res);
}

export function verifyCsrf(req: IncomingMessage): { ok: boolean; reason?: string } {
  const method = (req.method || "GET").toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return { ok: true };
  }

  const fetchSite = String(req.headers["sec-fetch-site"] || "").toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "same-site" && fetchSite !== "none") {
    return { ok: false, reason: "Cross-site request blocked" };
  }

  const origin = req.headers.origin;
  if (origin) {
    if (!ALLOWED_ORIGINS.has(origin.replace(/\/+$/, ""))) {
      return { ok: false, reason: "Untrusted origin" };
    }
  } else if (req.headers.referer) {
    try {
      const refOrigin = new URL(req.headers.referer).origin;
      if (!ALLOWED_ORIGINS.has(refOrigin)) {
        return { ok: false, reason: "Untrusted referer" };
      }
    } catch {
      return { ok: false, reason: "Malformed referer" };
    }
  } else if (env.isProd) {
    return { ok: false, reason: "Missing origin header" };
  }

  if (req.headers["x-requested-with"] !== "HabitVault") {
    return { ok: false, reason: "Missing X-Requested-With header" };
  }

  const cookies = parseCookies(req);
  const cookieToken = cookies[CSRF_COOKIE_NAME] || "";
  const headerToken = String(req.headers[CSRF_HEADER_NAME] || "");

  if (!cookieToken || !headerToken) {
    return { ok: false, reason: "Missing CSRF token" };
  }

  const bufA = Buffer.from(cookieToken, "utf-8");
  const bufB = Buffer.from(headerToken, "utf-8");
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return { ok: false, reason: "CSRF token mismatch" };
  }

  if (!isValidSignedCsrfToken(cookieToken)) {
    return { ok: false, reason: "Invalid CSRF signature" };
  }

  return { ok: true };
}

export function applySecurityHeaders(
  req: IncomingMessage,
  res: ServerResponse,
  options: { isApi?: boolean; isImmutableAsset?: boolean; requestId?: string } = {}
): void {
  const { isApi = false, isImmutableAsset = false, requestId } = options;

  if (requestId) {
    res.setHeader("X-Request-Id", requestId);
  }

  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet, noimageindex");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  res.setHeader("X-Download-Options", "noopen");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader("Origin-Agent-Cluster", "?1");
  res.setHeader(
    "Permissions-Policy",
    "accelerometer=(), autoplay=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=(), interest-cohort=()"
  );

  if (isApi) {
    res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; sandbox");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.setHeader("Vary", "Cookie, Accept-Encoding");
  } else {
    res.setHeader(
      "Content-Security-Policy",
      [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "font-src 'self'",
        "img-src 'self' data:",
        "connect-src 'self'",
        "media-src 'none'",
        "worker-src 'self'",
        "manifest-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
        ...(env.forceHttps ? ["upgrade-insecure-requests"] : []),
      ].join("; ")
    );

    if (isImmutableAsset) {
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    } else {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    }
  }

  const forwardedProto = req.headers["x-forwarded-proto"];
  if (env.forceHttps || forwardedProto === "https") {
    res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  }
}

export function getClientIp(req: IncomingMessage): string {
  if (env.trustProxy) {
    const cfIp = req.headers["cf-connecting-ip"];
    if (typeof cfIp === "string" && cfIp.trim()) return cfIp.trim();
    const xff = req.headers["x-forwarded-for"];
    if (typeof xff === "string" && xff.trim()) {
      return xff.split(",")[0].trim();
    }
  }
  return req.socket.remoteAddress || "unknown";
}

interface Bucket {
  count: number;
  resetAt: number;
  blockedUntil: number;
}

export class RateLimiter {
  private readonly buckets = new Map<string, Bucket>();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly lockoutMs: number;
  private readonly maxKeys: number;

  constructor(maxRequests: number, windowMs: number, lockoutMs = 0, maxKeys = 5000) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.lockoutMs = lockoutMs;
    this.maxKeys = maxKeys;

    const timer = setInterval(() => {
      const now = Date.now();
      for (const [k, b] of this.buckets) {
        if (b.resetAt <= now && b.blockedUntil <= now) this.buckets.delete(k);
      }
    }, 3 * 60 * 1000);
    timer.unref();
  }

  check(key: string): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    const existing = this.buckets.get(key);

    if (existing && existing.blockedUntil > now) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((existing.blockedUntil - now) / 1000)),
      };
    }

    if (!existing || existing.resetAt <= now) {
      if (this.buckets.size >= this.maxKeys) {
        const firstKey = this.buckets.keys().next().value;
        if (firstKey) this.buckets.delete(firstKey);
      }
      this.buckets.set(key, { count: 1, resetAt: now + this.windowMs, blockedUntil: 0 });
      return { allowed: true, retryAfterSec: 0 };
    }

    if (existing.count >= this.maxRequests) {
      if (this.lockoutMs > 0) {
        existing.blockedUntil = now + this.lockoutMs;
      }
      const waitUntil = Math.max(existing.resetAt, existing.blockedUntil);
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((waitUntil - now) / 1000)),
      };
    }

    existing.count += 1;
    return { allowed: true, retryAfterSec: 0 };
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }
}

export const authRateLimiter = new RateLimiter(6, 15 * 60 * 1000, 15 * 60 * 1000);
export const writeRateLimiter = new RateLimiter(60, 60 * 1000);
export const readRateLimiter = new RateLimiter(180, 60 * 1000);

export function sendJson(
  res: ServerResponse,
  status: number,
  payload: unknown,
  req?: IncomingMessage
): void {
  if (res.headersSent || res.writableEnded) return;
  const body = JSON.stringify(payload);

  if (status === 200 && req && req.method === "GET") {
    const etag = `W/"${crypto.createHash("sha1").update(body).digest("base64url")}"`;
    res.setHeader("ETag", etag);
    if (req.headers["if-none-match"] === etag) {
      res.writeHead(304);
      res.end();
      return;
    }
  }

  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

export function sendError(
  res: ServerResponse,
  status: number,
  code: string,
  message: string,
  fields?: Record<string, string>
): void {
  sendJson(res, status, {
    error: {
      code,
      message,
      ...(fields && Object.keys(fields).length > 0 ? { fields } : {}),
    },
  });
}

export async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const contentType = String(req.headers["content-type"] || "").toLowerCase();
  const contentLength = Number(req.headers["content-length"] || 0);

  if (contentLength > MAX_JSON_BYTES) {
    throw new Error("PAYLOAD_TOO_LARGE");
  }

  if (contentLength > 0 && !contentType.includes("application/json")) {
    throw new Error("UNSUPPORTED_MEDIA_TYPE");
  }

  const chunks: Buffer[] = [];
  let total = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_JSON_BYTES) {
      throw new Error("PAYLOAD_TOO_LARGE");
    }
    chunks.push(buf);
  }

  if (chunks.length === 0) return {};

  if (!contentType.includes("application/json")) {
    throw new Error("UNSUPPORTED_MEDIA_TYPE");
  }

  try {
    return safeJsonParse(Buffer.concat(chunks).toString("utf-8"));
  } catch (err) {
    if (err instanceof Error && err.message === "POLLUTION_ATTEMPT") {
      throw new Error("POLLUTION_ATTEMPT");
    }
    throw new Error("INVALID_JSON");
  }
}
