import {
  ALGORITHM,
  IV_LENGTH,
  KDF_NAME,
  SALT_LENGTH,
  SCRYPT_MAX_N,
  SCRYPT_MAX_P,
  SCRYPT_MAX_R,
  TAG_LENGTH
} from "../constants.js";
import { ErrorCode } from "../errors/error-codes.js";
import { YamakawaError } from "../errors/yamakawa-error.js";
import { decodeBase64Url } from "./base64url.js";
import type { EncryptedEnvelopeV1 } from "./envelope.js";

type JsonRecord = Record<string, unknown>;

export type DecodedEnvelopeV1 = {
  envelope: EncryptedEnvelopeV1;
  salt: Buffer;
  iv: Buffer;
  ciphertext: Buffer;
  tag: Buffer;
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPowerOfTwo(value: number): boolean {
  return Number.isInteger(value) && value > 1 && (value & (value - 1)) === 0;
}

function requireString(record: JsonRecord, field: string): string {
  const value = record[field];
  if (typeof value !== "string") {
    throw new YamakawaError(`Invalid envelope: ${field} must be a string.`, ErrorCode.Format);
  }
  return value;
}

function requireNumber(record: JsonRecord, field: string): number {
  const value = record[field];
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new YamakawaError(`Invalid envelope: ${field} must be a positive integer.`, ErrorCode.Format);
  }
  return value;
}

export function parseEnvelope(inputJson: string): DecodedEnvelopeV1 {
  let parsed: unknown;
  try {
    parsed = JSON.parse(inputJson);
  } catch {
    throw new YamakawaError("Invalid JSON envelope.", ErrorCode.Format);
  }

  if (!isRecord(parsed)) {
    throw new YamakawaError("Invalid envelope.", ErrorCode.Format);
  }
  if (parsed.v !== 1) {
    throw new YamakawaError("Unsupported yamakawa message version.", ErrorCode.Unsupported);
  }
  if (parsed.alg !== ALGORITHM) {
    throw new YamakawaError("Unsupported encryption algorithm.", ErrorCode.Unsupported);
  }
  if (!isRecord(parsed.kdf)) {
    throw new YamakawaError("Invalid envelope: kdf must be an object.", ErrorCode.Format);
  }
  if (parsed.kdf.name !== KDF_NAME) {
    throw new YamakawaError("Unsupported key derivation function.", ErrorCode.Unsupported);
  }

  const n = requireNumber(parsed.kdf, "n");
  const r = requireNumber(parsed.kdf, "r");
  const p = requireNumber(parsed.kdf, "p");
  if (!isPowerOfTwo(n)) {
    throw new YamakawaError("Invalid scrypt parameters.", ErrorCode.Format);
  }
  if (n > SCRYPT_MAX_N || r > SCRYPT_MAX_R || p > SCRYPT_MAX_P) {
    throw new YamakawaError("Scrypt parameters exceed supported limits.", ErrorCode.Format);
  }

  const saltText = requireString(parsed.kdf, "salt");
  const ivText = requireString(parsed, "iv");
  const ctText = requireString(parsed, "ct");
  const tagText = requireString(parsed, "tag");

  const salt = decodeBase64Url(saltText);
  const iv = decodeBase64Url(ivText);
  const ciphertext = decodeBase64Url(ctText);
  const tag = decodeBase64Url(tagText);

  if (salt.length !== SALT_LENGTH || iv.length !== IV_LENGTH || tag.length !== TAG_LENGTH) {
    throw new YamakawaError("Invalid envelope field length.", ErrorCode.Format);
  }

  return {
    envelope: {
      v: 1,
      alg: ALGORITHM,
      kdf: { name: KDF_NAME, n, r, p, salt: saltText },
      iv: ivText,
      ct: ctText,
      tag: tagText
    },
    salt,
    iv,
    ciphertext,
    tag
  };
}
