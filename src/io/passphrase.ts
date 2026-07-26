import { createReadStream, createWriteStream, openSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { stdin, stderr, env } from "node:process";
import type { ReadStream, WriteStream } from "node:tty";
import { CLI_PASSPHRASE_WARNING } from "../constants.js";
import { ErrorCode } from "../errors/error-codes.js";
import { YamakawaError } from "../errors/yamakawa-error.js";

export type PassphraseSource =
  | { kind: "prompt" }
  | { kind: "literal"; value: string }
  | { kind: "file"; path: string }
  | { kind: "env"; name: string };

function stripOneTrailingNewline(value: Buffer): Buffer {
  if (value.length >= 2 && value.at(-2) === 13 && value.at(-1) === 10) {
    return value.subarray(0, -2);
  }
  if (value.at(-1) === 10 || value.at(-1) === 13) {
    return value.subarray(0, -1);
  }
  return value;
}

function rejectEmpty(passphrase: Buffer): Buffer {
  if (passphrase.length === 0) {
    throw new YamakawaError("Passphrase must not be empty.", ErrorCode.CliUsage);
  }
  return passphrase;
}

function openTty(): { input: ReadStream; output: WriteStream; close: () => void } | undefined {
  const inputPath = process.platform === "win32" ? "CONIN$" : "/dev/tty";
  const outputPath = process.platform === "win32" ? "CONOUT$" : "/dev/tty";
  try {
    const inputFd = openSync(inputPath, "r");
    const outputFd = openSync(outputPath, "w");
    const input = createReadStream("", { fd: inputFd, autoClose: true }) as unknown as ReadStream;
    const output = createWriteStream("", { fd: outputFd, autoClose: true }) as unknown as WriteStream;
    return {
      input,
      output,
      close: () => {
        input.destroy();
        output.destroy();
      }
    };
  } catch {
    return undefined;
  }
}

async function readHiddenLine(prompt: string): Promise<string> {
  const tty = stdin.isTTY ? undefined : openTty();
  const input = tty?.input ?? stdin;
  const output = tty?.output ?? stderr;

  if (!input.isTTY || !output.isTTY || typeof input.setRawMode !== "function") {
    tty?.close();
    throw new YamakawaError("Passphrase is required, but no interactive terminal is available.", ErrorCode.CliUsage);
  }

  return await new Promise<string>((resolve, reject) => {
    const bytes: number[] = [];
    const cleanup = (): void => {
      input.setRawMode(false);
      input.pause();
      input.off("data", onData);
      tty?.close();
    };
    const fail = (error: Error): void => {
      cleanup();
      reject(error);
    };
    const onData = (chunk: Buffer): void => {
      for (const byte of chunk) {
        if (byte === 3) {
          output.write("\n");
          fail(new YamakawaError("Interrupted.", ErrorCode.Interrupted));
          return;
        }
        if (byte === 13 || byte === 10) {
          output.write("\n");
          cleanup();
          resolve(Buffer.from(bytes).toString("utf8"));
          return;
        }
        if (byte === 127 || byte === 8) {
          bytes.pop();
          continue;
        }
        bytes.push(byte);
      }
    };

    output.write(prompt);
    input.setRawMode(true);
    input.resume();
    input.on("data", onData);
  });
}

export async function getPassphrase(
  source: PassphraseSource,
  decryptMode: boolean,
  noConfirm: boolean
): Promise<Buffer> {
  if (source.kind === "literal") {
    stderr.write(`${CLI_PASSPHRASE_WARNING}\n`);
    return rejectEmpty(Buffer.from(source.value, "utf8"));
  }
  if (source.kind === "file") {
    return rejectEmpty(stripOneTrailingNewline(await readFile(source.path)));
  }
  if (source.kind === "env") {
    const value = env[source.name];
    if (value === undefined) {
      throw new YamakawaError("Passphrase environment variable is not set.", ErrorCode.CliUsage);
    }
    return rejectEmpty(Buffer.from(value, "utf8"));
  }

  const first = await readHiddenLine("Passphrase: ");
  const firstBuffer = rejectEmpty(Buffer.from(first, "utf8"));
  if (!decryptMode && !noConfirm) {
    const second = await readHiddenLine("Confirm passphrase: ");
    if (first !== second) {
      firstBuffer.fill(0);
      throw new YamakawaError("Passphrases do not match.", ErrorCode.CliUsage);
    }
  }
  return firstBuffer;
}
