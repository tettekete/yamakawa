import { ErrorCode } from "../errors/error-codes.js";
import { YamakawaError } from "../errors/yamakawa-error.js";

const BASE64URL_RE = /^[A-Za-z0-9_-]*$/;

export function encodeBase64Url(data: Buffer): string {
  return data.toString("base64url");
}

export function decodeBase64Url(value: string): Buffer {
  if (!BASE64URL_RE.test(value) || value.length % 4 === 1) {
    throw new YamakawaError("Invalid Base64URL data.", ErrorCode.Format);
  }

  const decoded = Buffer.from(value, "base64url");
  if (decoded.toString("base64url") !== value) {
    throw new YamakawaError("Invalid Base64URL data.", ErrorCode.Format);
  }
  return decoded;
}
