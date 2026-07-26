import { constants as fsConstants } from "node:fs";
import { access, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, basename, join } from "node:path";
import { randomBytes } from "node:crypto";
import { ErrorCode } from "../errors/error-codes.js";
import { YamakawaError } from "../errors/yamakawa-error.js";

async function exists(path: string): Promise<boolean> {
  try {
    await access(path, fsConstants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export async function writeAtomic(path: string, data: Buffer, force: boolean): Promise<void> {
  if (!force && (await exists(path))) {
    throw new YamakawaError("Output file already exists. Use --force to overwrite.", ErrorCode.Io);
  }

  const dir = dirname(path);
  await mkdir(dir, { recursive: true });
  const tempPath = join(dir, `${basename(path)}.yamakawa-tmp-${randomBytes(8).toString("hex")}`);

  try {
    await writeFile(tempPath, data, { flag: "wx" });
    if (!force && (await exists(path))) {
      throw new YamakawaError("Output file already exists. Use --force to overwrite.", ErrorCode.Io);
    }
    await rename(tempPath, path);
  } catch (error) {
    await rm(tempPath, { force: true }).catch(() => undefined);
    throw error;
  }
}
