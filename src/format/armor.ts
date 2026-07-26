import { ARMOR_BEGIN, ARMOR_END } from "../constants.js";
import { ErrorCode } from "../errors/error-codes.js";
import { YamakawaError } from "../errors/yamakawa-error.js";
import { decodeBase64Url } from "./base64url.js";

export function armor(json: string): string {
  const encoded = Buffer.from(json, "utf8").toString("base64url");
  const lines = encoded.match(/.{1,64}/g) ?? [""];
  return `${ARMOR_BEGIN}\n${lines.join("\n")}\n${ARMOR_END}\n`;
}

export function dearmor(input: string): string {
  const trimmed = input.trim();
  if (trimmed.startsWith("{")) {
    return trimmed;
  }

  const lines = trimmed.split(/\r?\n/);
  if (lines[0] !== ARMOR_BEGIN) {
    throw new YamakawaError("Invalid armor: missing begin line.", ErrorCode.Format);
  }
  if (lines.at(-1) !== ARMOR_END) {
    throw new YamakawaError("Invalid armor: missing end line.", ErrorCode.Format);
  }

  const body = lines.slice(1, -1).join("").replace(/\s+/g, "");
  return decodeBase64Url(body).toString("utf8");
}
