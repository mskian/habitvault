export class ApiError extends Error {
  status: number;
  code: string;
  fields?: Record<string, string>;

  constructor(status: number, code: string, message: string, fields?: Record<string, string>) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

let unauthorizedHandler: (() => void) | null = null;
let cachedCsrfToken: string | null = null;
let csrfPromise: Promise<string> | null = null;

export function setUnauthorizedHandler(fn: () => void): void {
  unauthorizedHandler = fn;
}

function setCachedCsrfToken(token: string | null | undefined): void {
  if (typeof token === "string" && token.length > 10) {
    cachedCsrfToken = token;
  }
}

function readCsrfCookie(): string | null {
  const parts = document.cookie ? document.cookie.split(";") : [];
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === "__Host-hv_csrf" || key === "hv_csrf") {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return cachedCsrfToken;
}

async function ensureCsrfToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh) {
    const existing = readCsrfCookie();
    if (existing) return existing;
  }

  if (!csrfPromise) {
    csrfPromise = fetch("/api/csrf", { credentials: "include", cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to fetch CSRF token");
        const data = (await res.json()) as { csrfToken?: string };
        const token = data.csrfToken || readCsrfCookie() || "";
        setCachedCsrfToken(token);
        return token;
      })
      .finally(() => {
        csrfPromise = null;
      });
  }
  return csrfPromise;
}

async function parseErrorResponse(res: Response): Promise<ApiError> {
  const isJson = res.headers.get("content-type")?.includes("application/json");
  const data = isJson ? await res.json().catch(() => null) : null;

  if (data && typeof data === "object" && "error" in data) {
    const errObj = data.error;
    if (typeof errObj === "string") {
      return new ApiError(res.status, "API_ERROR", errObj);
    }
    if (errObj && typeof errObj === "object") {
      return new ApiError(
        res.status,
        String(errObj.code || "API_ERROR"),
        String(errObj.message || `Request failed (${res.status})`),
        errObj.fields as Record<string, string> | undefined
      );
    }
  }

  return new ApiError(res.status, "API_ERROR", `Request failed (${res.status})`);
}

function buildHeaders(options: RequestInit, accept: string): Headers {
  const headers = new Headers(options.headers);
  if (!headers.has("Accept")) {
    headers.set("Accept", accept);
  }
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  return headers;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  _retriedCsrf = false
): Promise<T> {
  const method = (options.method || "GET").toUpperCase();
  const isMutation = method !== "GET" && method !== "HEAD";
  const headers = buildHeaders(options, "application/json");

  if (isMutation) {
    headers.set("X-Requested-With", "HabitVault");
    const token = await ensureCsrfToken(false);
    if (token) {
      headers.set("X-CSRF-Token", token);
    }
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...options,
      credentials: "include",
      cache: "no-store",
      headers,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Cannot reach the server. Check your connection and try again."
    );
  }

  if (!res.ok) {
    const err = await parseErrorResponse(res);
    if (isMutation && err.code === "CSRF_INVALID" && !_retriedCsrf) {
      await ensureCsrfToken(true);
      return apiFetch<T>(path, options, true);
    }
    if (
      res.status === 401 &&
      !path.startsWith("/api/login") &&
      !path.startsWith("/api/setup") &&
      unauthorizedHandler
    ) {
      unauthorizedHandler();
    }
    throw err;
  }

  if (res.status === 204) return undefined as T;
  const json = (await res.json()) as T;
  if (json && typeof json === "object" && "csrfToken" in json) {
    setCachedCsrfToken((json as { csrfToken?: string }).csrfToken);
  }
  return json;
}

export async function apiFetchBlob(path: string): Promise<Blob> {
  let res: Response;
  try {
    res = await fetch(path, {
      credentials: "include",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Cannot reach the server. Check your connection and try again."
    );
  }

  if (!res.ok) {
    const err = await parseErrorResponse(res);
    if (res.status === 401 && unauthorizedHandler) {
      unauthorizedHandler();
    }
    throw err;
  }

  return res.blob();
}
