import type { ErrorCode } from "./error-codes.js";

export class YamakawaError extends Error {
  public readonly code: ErrorCode;

  public constructor(message: string, code: ErrorCode) {
    super(message);
    this.name = "YamakawaError";
    this.code = code;
  }
}
