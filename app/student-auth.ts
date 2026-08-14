const encoder = new TextEncoder();
const CURRENT_ITERATIONS = 600_000;
const LEGACY_ITERATIONS = 210_000;
const DUMMY_PASSWORD_SALT = "AAAAAAAAAAAAAAAAAAAAAA";
const DUMMY_PASSWORD_HASH = "PhQ9JjdQmQT6NGJ8TzLTBUUAqG5bRbxb7yASf0SfH-Y";

export async function hashPassword(password: string, salt = randomToken(16), iterations = CURRENT_ITERATIONS) {
  return { hash: await derivePassword(password, salt, iterations), salt };
}

export async function verifyPassword(password: string, salt: string, expectedHash: string) {
  const currentHash = await derivePassword(password, salt, CURRENT_ITERATIONS);
  if (constantTimeEquals(currentHash, expectedHash)) return { valid: true, needsRehash: false };
  const legacyHash = await derivePassword(password, salt, LEGACY_ITERATIONS);
  const valid = constantTimeEquals(legacyHash, expectedHash);
  return { valid, needsRehash: valid };
}

export async function verifyPasswordOrDummy(password: string, credentials?: { passwordSalt: string; passwordHash: string } | null) {
  const result = await verifyPassword(
    password,
    credentials?.passwordSalt ?? DUMMY_PASSWORD_SALT,
    credentials?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );
  return credentials ? result : { valid: false, needsRehash: false };
}

async function derivePassword(password: string, salt: string, iterations: number) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: fromBase64Url(salt), iterations },
    key,
    256,
  );
  return toBase64Url(new Uint8Array(bits));
}

function constantTimeEquals(hash: string, expectedHash: string) {
  if (hash.length !== expectedHash.length) return false;
  let difference = 0;
  for (let i = 0; i < hash.length; i += 1) difference |= hash.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  return difference === 0;
}

export function secureTokenEquals(value: string, expectedValue: string) {
  return constantTimeEquals(value, expectedValue);
}

export async function hashToken(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(token));
  return toBase64Url(new Uint8Array(digest));
}

export function randomToken(length = 32) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

function toBase64Url(bytes: Uint8Array) {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function fromBase64Url(value: string) {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
