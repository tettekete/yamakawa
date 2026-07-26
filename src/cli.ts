#!/usr/bin/env node
import { parseArgs } from "node:util";
import { argv, stderr } from "node:process";
import { VERSION } from "./constants.js";
import { decrypt } from "./crypto/decrypt.js";
import { encrypt } from "./crypto/encrypt.js";
import { ErrorCode } from "./errors/error-codes.js";
import { YamakawaError } from "./errors/yamakawa-error.js";
import { readInput } from "./io/input.js";
import { writeOutput } from "./io/output.js";
import { getPassphrase, type PassphraseSource } from "./io/passphrase.js";

const HELP = `Usage: yamakawa [options] [input-file]

Encrypt or decrypt bytes with a passphrase.

Options:
  -d, --decrypt                 Decrypt input
  -o, --output <file>           Write output to file
  -p, --passphrase <text>       Read passphrase from CLI argument
      --passphrase-file <file>  Read passphrase from file
      --passphrase-env <name>   Read passphrase from environment variable
  -f, --force                   Overwrite output file
      --no-confirm              Skip encryption passphrase confirmation
      --raw                     Output raw JSON envelope when encrypting
  -q, --quiet                   Suppress normal messages
  -v, --version                 Print version
  -h, --help                    Print help
`;

type CliOptions = {
  decrypt: boolean;
  output: string | undefined;
  passphraseSource: PassphraseSource;
  force: boolean;
  noConfirm: boolean;
  raw: boolean;
};

function asString(
  value: string | boolean | (string | boolean)[] | undefined,
  name: string
): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string" || Array.isArray(value)) {
    throw new YamakawaError(`${name} requires a value.`, ErrorCode.CliUsage);
  }
  return value;
}

function parseCli(): { options: CliOptions; inputFile: string | undefined; earlyExit?: number } {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args: argv.slice(2),
      allowPositionals: true,
      options: {
        decrypt: { type: "boolean", short: "d", default: false },
        output: { type: "string", short: "o" },
        passphrase: { type: "string", short: "p" },
        "passphrase-file": { type: "string" },
        "passphrase-env": { type: "string" },
        force: { type: "boolean", short: "f", default: false },
        "no-confirm": { type: "boolean", default: false },
        raw: { type: "boolean", default: false },
        quiet: { type: "boolean", short: "q", default: false },
        version: { type: "boolean", short: "v", default: false },
        help: { type: "boolean", short: "h", default: false }
      },
      strict: true
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid arguments.";
    throw new YamakawaError(message, ErrorCode.CliUsage);
  }

  if (parsed.values.help === true) {
    stderr.write(HELP);
    return { earlyExit: 0, inputFile: undefined, options: defaultOptions() };
  }
  if (parsed.values.version === true) {
    stderr.write(`${VERSION}\n`);
    return { earlyExit: 0, inputFile: undefined, options: defaultOptions() };
  }
  if (parsed.positionals.length > 1) {
    throw new YamakawaError("At most one input file may be specified.", ErrorCode.CliUsage);
  }

  const passphrase = asString(parsed.values.passphrase, "--passphrase");
  const passphraseFile = asString(parsed.values["passphrase-file"], "--passphrase-file");
  const passphraseEnv = asString(parsed.values["passphrase-env"], "--passphrase-env");
  const passphraseSources = [passphrase, passphraseFile, passphraseEnv].filter(
    (value) => value !== undefined
  ).length;
  if (passphraseSources > 1) {
    throw new YamakawaError("Specify only one passphrase source.", ErrorCode.CliUsage);
  }

  const passphraseSource: PassphraseSource =
    passphrase !== undefined
      ? { kind: "literal", value: passphrase }
      : passphraseFile !== undefined
        ? { kind: "file", path: passphraseFile }
        : passphraseEnv !== undefined
          ? { kind: "env", name: passphraseEnv }
          : { kind: "prompt" };

  return {
    inputFile: parsed.positionals[0],
    options: {
      decrypt: parsed.values.decrypt === true,
      output: asString(parsed.values.output, "--output"),
      passphraseSource,
      force: parsed.values.force === true,
      noConfirm: parsed.values["no-confirm"] === true,
      raw: parsed.values.raw === true
    }
  };
}

function defaultOptions(): CliOptions {
  return {
    decrypt: false,
    output: undefined,
    passphraseSource: { kind: "prompt" },
    force: false,
    noConfirm: false,
    raw: false
  };
}

function codeForUnknownError(error: unknown): number {
  if (error instanceof YamakawaError) {
    return error.code;
  }
  return ErrorCode.General;
}

function messageForError(error: unknown): string {
  if (error instanceof YamakawaError) {
    return error.message;
  }
  return "Unexpected error.";
}

async function main(): Promise<void> {
  const { options, inputFile, earlyExit } = parseCli();
  if (earlyExit !== undefined) {
    process.exitCode = earlyExit;
    return;
  }

  const input = await readInput(inputFile);
  const passphrase = await getPassphrase(options.passphraseSource, options.decrypt, options.noConfirm);
  try {
    const output = options.decrypt
      ? (await decrypt({ inputText: input.toString("utf8"), passphrase })).plaintext
      : Buffer.from((await encrypt({ plaintext: input, passphrase, raw: options.raw })).text, "utf8");
    await writeOutput(options.output, output, options.force);
  } finally {
    passphrase.fill(0);
  }
}

main().catch((error: unknown) => {
  stderr.write(`yamakawa: error: ${messageForError(error)}\n`);
  process.exitCode = codeForUnknownError(error);
});

export { parseCli };
