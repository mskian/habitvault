import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import type { IncomingMessage, ServerResponse } from "node:http";
import { applySecurityHeaders } from "./security.js";

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

const COMPRESSIBLE_EXTS = new Set([".html", ".js", ".css", ".json", ".svg", ".txt"]);
const STATIC_ASSET_EXTS = new Set([
  ".js",
  ".css",
  ".woff2",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".svg",
  ".ico",
  ".json",
  ".webmanifest",
  ".map",
  ".txt",
  ".wasm",
]);

interface CachedAsset {
  mime: string;
  raw: Buffer;
  gzip?: Buffer;
  br?: Buffer;
  etag: string;
  isImmutable: boolean;
}

export class StaticAssetServer {
  private readonly rootDir: string;
  private readonly cache = new Map<string, CachedAsset>();
  private readonly ready: boolean;

  constructor(rootDir: string) {
    this.rootDir = rootDir;
    this.ready = fs.existsSync(path.join(rootDir, "index.html"));
    if (this.ready) {
      this.preloadDirectory(rootDir);
    }
  }

  private preloadDirectory(dir: string): void {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        this.preloadDirectory(fullPath);
        continue;
      }
      const ext = path.extname(entry.name).toLowerCase();
      const mime = MIME_TYPES[ext];
      if (!mime) continue;

      const raw = fs.readFileSync(fullPath);
      const relUrl = "/" + path.relative(this.rootDir, fullPath).split(path.sep).join("/");
      const isImmutable = relUrl.startsWith("/assets/") || ext === ".woff2";
      const etag = `"${crypto.createHash("sha1").update(raw).digest("base64url")}"`;

      const asset: CachedAsset = { mime, raw, etag, isImmutable };
      if (COMPRESSIBLE_EXTS.has(ext) && raw.length >= 1024) {
        asset.br = zlib.brotliCompressSync(raw, {
          params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 },
        });
        asset.gzip = zlib.gzipSync(raw, { level: 6 });
      }
      this.cache.set(relUrl, asset);
    }
  }

  serve(req: IncomingMessage, res: ServerResponse, pathname: string, requestId: string): boolean {
    if (!this.ready || pathname.includes("\0")) return false;

    const normalized = path.posix.normalize(pathname);
    if (normalized.includes("..") || normalized.includes("\0")) return false;

    const ext = path.posix.extname(normalized).toLowerCase();
    const asset =
      this.cache.get(normalized) ||
      (STATIC_ASSET_EXTS.has(ext) ? undefined : this.cache.get("/index.html"));
    if (!asset) return false;

    applySecurityHeaders(req, res, {
      isApi: false,
      isImmutableAsset: asset.isImmutable,
      requestId,
    });

    res.setHeader("ETag", asset.etag);
    res.setHeader("Vary", "Accept-Encoding");

    if (req.headers["if-none-match"] === asset.etag) {
      res.writeHead(304);
      res.end();
      return true;
    }

    const acceptEncoding = String(req.headers["accept-encoding"] || "");
    let body = asset.raw;
    let encoding: string | undefined;

    if (asset.br && acceptEncoding.includes("br")) {
      body = asset.br;
      encoding = "br";
    } else if (asset.gzip && acceptEncoding.includes("gzip")) {
      body = asset.gzip;
      encoding = "gzip";
    }

    const headers: Record<string, string | number> = {
      "Content-Type": asset.mime,
      "Content-Length": body.length,
    };
    if (encoding) {
      headers["Content-Encoding"] = encoding;
    }

    res.writeHead(200, headers);
    if (req.method === "HEAD") {
      res.end();
    } else {
      res.end(body);
    }
    return true;
  }
}
