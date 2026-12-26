import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { APP_VERSION } from "./constants.js";
import { env } from "./env.js";
import { closeDatabaseGracefully, initAppTables, runSqliteOptimize } from "./db.js";
import { getStatements } from "./queries.js";
import { ensureAuthSchema } from "./auth.js";
import { logError, logInfo } from "./logger.js";
import { StaticAssetServer } from "./static.js";
import {
  applySecurityHeaders,
  getClientIp,
  readRateLimiter,
  sendError,
  sendJson,
  verifyCsrf,
  writeRateLimiter,
} from "./security.js";
import { handleAuthRoutes } from "./routes/auth-routes.js";
import { handleDayRoutes } from "./routes/day-routes.js";
import { handleHabitRoutes } from "./routes/habit-routes.js";
import { handleGoalsRoutes } from "./routes/goals-routes.js";
import { handleSettingsRoutes } from "./routes/settings-routes.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIR = fs.existsSync(path.resolve(__dirname, "../client/index.html"))
  ? path.resolve(__dirname, "../client")
  : path.resolve(__dirname, "../dist/client");

const ALLOWED_HTTP_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"]);
const MAX_URL_LENGTH = 2048;

function sanitizeHostHeader(raw: string | undefined): string {
  if (!raw) return "localhost";
  const cleaned = raw.trim();
  if (/^[a-zA-Z0-9.:[\]-]{1,255}$/.test(cleaned)) {
    return cleaned;
  }
  return "localhost";
}

async function bootstrap() {
  initAppTables();
  await ensureAuthSchema();
  getStatements();

  const staticServer = new StaticAssetServer(CLIENT_DIR);
  const optimizeTimer = setInterval(runSqliteOptimize, 6 * 60 * 60 * 1000);
  optimizeTimer.unref();

  const server = http.createServer(async (req, res) => {
    const requestId = crypto.randomBytes(8).toString("hex");
    const method = (req.method || "GET").toUpperCase();

    if (!ALLOWED_HTTP_METHODS.has(method)) {
      applySecurityHeaders(req, res, { isApi: true, requestId });
      res.setHeader("Allow", "GET, HEAD, POST, PUT, PATCH, DELETE");
      sendError(res, 405, "METHOD_NOT_ALLOWED", "HTTP method not allowed.");
      return;
    }

    if (!req.url || req.url.length > MAX_URL_LENGTH) {
      applySecurityHeaders(req, res, { isApi: true, requestId });
      sendError(res, 414, "URI_TOO_LONG", "Request URI too long.");
      return;
    }

    let url: URL;
    try {
      url = new URL(req.url, `http://${sanitizeHostHeader(req.headers.host)}`);
    } catch {
      applySecurityHeaders(req, res, { isApi: true, requestId });
      sendError(res, 400, "BAD_REQUEST", "Malformed request URL.");
      return;
    }

    const pathname = url.pathname;

    if (pathname === "/robots.txt" && (method === "GET" || method === "HEAD")) {
      applySecurityHeaders(req, res, { isApi: false, requestId });
      const body = "User-agent: *\nDisallow: /\n";
      res.writeHead(200, {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Length": Buffer.byteLength(body),
      });
      res.end(method === "HEAD" ? undefined : body);
      return;
    }

    if (pathname === "/api/health" && method === "GET") {
      applySecurityHeaders(req, res, { isApi: true, requestId });
      sendJson(res, 200, { status: "ok" });
      return;
    }

    if (pathname.startsWith("/api/auth")) {
      applySecurityHeaders(req, res, { isApi: true, requestId });
      sendError(res, 404, "NOT_FOUND", "Endpoint not found.");
      return;
    }

    if (pathname.startsWith("/api/")) {
      applySecurityHeaders(req, res, { isApi: true, requestId });

      const ip = getClientIp(req);
      const isMutation = method !== "GET" && method !== "HEAD";
      const limiter = isMutation ? writeRateLimiter : readRateLimiter;
      const rl = limiter.check(`${isMutation ? "w" : "r"}:${ip}`);

      if (!rl.allowed) {
        res.setHeader("Retry-After", String(rl.retryAfterSec));
        sendError(res, 429, "RATE_LIMITED", "Too many requests. Please slow down.");
        return;
      }

      const csrf = verifyCsrf(req);
      if (!csrf.ok) {
        sendError(res, 403, "CSRF_INVALID", csrf.reason || "CSRF validation failed.");
        return;
      }

      try {
        if (await handleAuthRoutes(req, res, pathname)) return;
        if (await handleDayRoutes(req, res, url)) return;
        if (await handleHabitRoutes(req, res, url)) return;
        if (await handleGoalsRoutes(req, res, pathname)) return;
        if (await handleSettingsRoutes(req, res, pathname)) return;
        sendError(res, 404, "NOT_FOUND", "Endpoint not found.");
      } catch (err) {
        const message = err instanceof Error ? err.message : "";

        if (message === "PAYLOAD_TOO_LARGE") {
          sendError(res, 413, "PAYLOAD_TOO_LARGE", "Request body exceeds 32 KB limit.");
          return;
        }
        if (message === "UNSUPPORTED_MEDIA_TYPE") {
          sendError(res, 415, "UNSUPPORTED_MEDIA_TYPE", "Content-Type must be application/json.");
          return;
        }
        if (message === "INVALID_JSON") {
          sendError(res, 400, "INVALID_JSON", "Malformed JSON request body.");
          return;
        }
        if (message === "POLLUTION_ATTEMPT") {
          sendError(res, 400, "FORBIDDEN_KEY", "Invalid property name in request payload.");
          return;
        }
        const sqliteCode = err instanceof Error && "errcode" in err ? Number(err.errcode) : 0;
        if (sqliteCode === 2067 || sqliteCode === 1555) {
          sendError(res, 409, "CONFLICT", "Record already exists.");
          return;
        }
        if ((sqliteCode & 255) === 19) {
          sendError(res, 400, "INVALID_DATA", "Request violated database validation rules.");
          return;
        }
        logError("api_unhandled_error", err, { reqId: requestId, method });
        sendError(res, 500, "INTERNAL_ERROR", "Something went wrong. Please try again.");
      }
      return;
    }

    if ((method === "GET" || method === "HEAD") && staticServer.serve(req, res, pathname, requestId)) {
      return;
    }

    applySecurityHeaders(req, res, { isApi: false, requestId });
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found.");
  });

  server.headersTimeout = 15_000;
  server.requestTimeout = 20_000;
  server.keepAliveTimeout = 5_000;
  server.maxHeadersCount = 64;

  let shuttingDown = false;
  const shutdown = (reason: string, exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(optimizeTimer);
    logInfo("server_shutdown", { reason });
    server.close(() => {
      closeDatabaseGracefully();
      process.exit(exitCode);
    });
    setTimeout(() => {
      closeDatabaseGracefully();
      process.exit(1);
    }, 5_000).unref();
  };

  server.on("error", (err) => {
    logError("server_listen_error", err);
    closeDatabaseGracefully();
    process.exit(1);
  });

  server.listen(env.port, env.host, () => {
    logInfo("server_started", { version: APP_VERSION, port: env.port, mode: env.nodeEnv });
  });

  process.on("SIGINT", () => shutdown("SIGINT", 0));
  process.on("SIGTERM", () => shutdown("SIGTERM", 0));
  process.on("unhandledRejection", (reason) => {
    logError("unhandled_rejection", reason);
  });
  process.on("uncaughtException", (err) => {
    logError("uncaught_exception", err);
    shutdown("uncaughtException", 1);
  });
}

bootstrap().catch((err) => {
  logError("bootstrap_failed", err);
  closeDatabaseGracefully();
  process.exit(1);
});
