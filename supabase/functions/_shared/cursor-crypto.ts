export const CURSOR_TTL_MS = 15 * 60 * 1000;
export const MAX_CURSOR_LENGTH = 4096;

export type CursorBinding = {
  contract_version: string;
  query_version: string;
  exception_family: string;
  date_from: string;
  date_to: string;
  limit: number;
};

export type DecodedCursor = {
  last_key: string;
  issued_at: number;
  expires_at: number;
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bindingBytes(binding: CursorBinding): Uint8Array {
  return encoder.encode([
    binding.contract_version,
    binding.query_version,
    binding.exception_family,
    binding.date_from,
    binding.date_to,
    String(binding.limit),
  ].join("|"));
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(token: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(token)) throw new Error("INVALID_CURSOR");
  const base64 = token.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - token.length % 4) % 4);
  const binary = atob(base64);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function encryptionKey(secret: string): Promise<CryptoKey> {
  if (typeof secret !== "string" || encoder.encode(secret).byteLength < 32) {
    throw new Error("CURSOR_SECRET_NOT_CONFIGURED");
  }
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
  return await crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function encodeCursor(
  binding: CursorBinding,
  lastKey: string,
  secret: string,
  now = Date.now(),
): Promise<string> {
  if (typeof lastKey !== "string" || !lastKey.trim() || lastKey.length > 512) {
    throw new Error("INVALID_CURSOR_KEY");
  }
  if (!Number.isSafeInteger(binding.limit) || binding.limit < 1 || binding.limit > 500) {
    throw new Error("INVALID_CURSOR_BINDING");
  }
  const payload = {
    version: 1,
    last_key: lastKey,
    issued_at: now,
    expires_at: now + CURSOR_TTL_MS,
  };
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await encryptionKey(secret);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: bindingBytes(binding), tagLength: 128 },
    key,
    encoder.encode(JSON.stringify(payload)),
  );
  const combined = new Uint8Array(iv.length + ciphertext.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(ciphertext), iv.length);
  const token = toBase64Url(combined);
  if (token.length > MAX_CURSOR_LENGTH) throw new Error("CURSOR_TOO_LARGE");
  return token;
}

export async function decodeCursor(
  token: string,
  binding: CursorBinding,
  secret: string,
  now = Date.now(),
): Promise<DecodedCursor> {
  if (typeof token !== "string" || !token || token.length > MAX_CURSOR_LENGTH) {
    throw new Error("INVALID_CURSOR");
  }
  try {
    const bytes = fromBase64Url(token);
    if (bytes.length < 29) throw new Error("INVALID_CURSOR");
    const iv = bytes.slice(0, 12);
    const ciphertext = bytes.slice(12);
    const key = await encryptionKey(secret);
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: bindingBytes(binding), tagLength: 128 },
      key,
      ciphertext,
    );
    const payload = JSON.parse(decoder.decode(plaintext));
    if (!payload || payload.version !== 1 ||
        typeof payload.last_key !== "string" || !payload.last_key.trim() || payload.last_key.length > 512 ||
        !Number.isSafeInteger(payload.issued_at) || !Number.isSafeInteger(payload.expires_at) ||
        payload.issued_at > now + 30_000 ||
        payload.expires_at <= now ||
        payload.expires_at - payload.issued_at > CURSOR_TTL_MS) {
      throw new Error("INVALID_CURSOR");
    }
    return {
      last_key: payload.last_key,
      issued_at: payload.issued_at,
      expires_at: payload.expires_at,
    };
  } catch {
    throw new Error("INVALID_CURSOR");
  }
}
