import { readFile } from "node:fs/promises";
import { stdin } from "node:process";
import { MAX_INPUT_SIZE } from "../constants.js";
import { ErrorCode } from "../errors/error-codes.js";
import { YamakawaError } from "../errors/yamakawa-error.js";

async function readStreamLimited(): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of stdin as AsyncIterable<Buffer | string>) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > MAX_INPUT_SIZE) {
      throw new YamakawaError("Input exceeds the maximum supported size of 64 MiB.", ErrorCode.Io);
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
}

export async function readInput(inputFile: string | undefined): Promise<Buffer> {
  if (inputFile !== undefined && inputFile !== "-") {
    const data = await readFile(inputFile);
    if (data.length > MAX_INPUT_SIZE) {
      throw new YamakawaError("Input exceeds the maximum supported size of 64 MiB.", ErrorCode.Io);
    }
    return data;
  }
  return readStreamLimited();
}
