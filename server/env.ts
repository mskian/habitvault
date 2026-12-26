import "dotenv/config";
import crypto from "node:crypto";
import path from "node:path";
import { logError, logWarn } from "./logger.js";

const isProd = process.env.NODE_ENV === "production";
const rawSecret = (process.env.BETTER_AUTH_SECRET || "").trim();

if (!rawSecret || rawSecret.length < 32 || rawSecret.startsWith("CHANGE_ME")) {
  if (isProd) {
    logError("env_missing_auth_secret");
    process.exit(1);
  }
  logWarn("env_using_dev_auth_secret");
}

const betterAuthSecret =
  rawSecret && rawSecret.length >= 32 && !rawSecret.startsWith("CHANGE_ME")
    ? rawSecret
    : "dev-only-insecure-secret-replace-before-production-0123456789";

const rawCsrfSecret = (process.env.CSRF_SECRET || "").trim();
const csrfSecret =
  rawCsrfSecret.length >= 32
    ? rawCsrfSecret
    : crypto
        .createHmac("sha256", betterAuthSecret)
        .update("habitvault:csrf:v2")
        .digest("hex");

const parsedPort = Number(process.env.PORT || 4825);
const port =
  Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535
    ? parsedPort
    : 4825;

const forceHttps =
  process.env.FORCE_HTTPS !== undefined
    ? process.env.FORCE_HTTPS === "true"
    : isProd;

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV || "development",
  isProd,
  host: process.env.HOST || "127.0.0.1",
  port,
  appOrigin: (process.env.APP_ORIGIN || "http://127.0.0.1:5173").replace(/\/+$/, ""),
  betterAuthUrl: (
    process.env.BETTER_AUTH_URL ||
    process.env.APP_ORIGIN ||
    "http://127.0.0.1:5173"
  ).replace(/\/+$/, ""),
  betterAuthSecret,
  csrfSecret,
  databasePath: path.resolve(process.env.DATABASE_PATH || "./data/habitvault.db"),
  trustProxy: process.env.TRUST_PROXY === "true",
  forceHttps,
});
