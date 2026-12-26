const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;
const BIDI_OVERRIDE_RE = /[\u202A-\u202E\u2066-\u2069\u200E\u200F]/g;
const HTML_TAG_RE = /<[^>]*>?/g;
const DANGEROUS_SCHEME_RE = /\b(?:javascript|vbscript|data|file)\s*:/gi;
const INLINE_HANDLER_RE = /\bon[a-z]{2,20}\s*=/gi;
const BLOCKED_JSON_KEYS = new Set(["__proto__", "prototype", "constructor"]);

export function sanitizePlainText(input: unknown, maxLen: number): string {
  if (typeof input !== "string") return "";
  return input
    .normalize("NFC")
    .replace(CONTROL_CHARS_RE, "")
    .replace(BIDI_OVERRIDE_RE, "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(HTML_TAG_RE, "")
    .replace(DANGEROUS_SCHEME_RE, "")
    .replace(INLINE_HANDLER_RE, "")
    .replace(/[<>`]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function safeJsonParse(raw: string): unknown {
  return JSON.parse(raw, (key, value) => {
    if (BLOCKED_JSON_KEYS.has(key)) {
      throw new Error("POLLUTION_ATTEMPT");
    }
    return value;
  });
}

export function maskIpAddress(ip: string | null | undefined): string {
  if (!ip) return "Unknown";
  const cleaned = ip.replace(/^::ffff:/, "");
  if (cleaned.includes(".")) {
    const parts = cleaned.split(".");
    if (parts.length === 4) return `${parts[0]}.${parts[1]}.*.*`;
  }
  if (cleaned.includes(":")) {
    const parts = cleaned.split(":");
    return `${parts.slice(0, 2).join(":")}:*`;
  }
  return "Hidden";
}
