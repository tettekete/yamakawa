import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, test } from "vitest";

const cli = join(process.cwd(), "dist", "cli.js");
const passphrase = "integration-passphrase";

function run(args: string[], input?: Buffer | string, env?: NodeJS.ProcessEnv) {
  return spawnSync(process.execPath, [cli, ...args], {
    input,
    env: { ...process.env, ...env }
  });
}

beforeAll(() => {
  execFileSync("npm", ["run", "build"], { stdio: "inherit" });
});

describe("cli integration", () => {
  test("encrypts from stdin and decrypts from stdin", () => {
    const encrypted = run(["--passphrase", passphrase], "hello");
    expect(encrypted.status).toBe(0);
    expect(encrypted.stderr.toString()).toContain("Warning:");

    const decrypted = run(["--decrypt", "--passphrase", passphrase], encrypted.stdout);
    expect(decrypted.status).toBe(0);
    expect(decrypted.stdout.toString()).toBe("hello");
  });

  test("uses file input and file output", () => {
    const dir = mkdtempSync(join(tmpdir(), "yamakawa-"));
    const input = join(dir, "plain.bin");
    const encryptedPath = join(dir, "plain.yamakawa");
    const output = join(dir, "plain.out");
    writeFileSync(input, Buffer.from([0, 1, 2, 255]));

    expect(run([input, "-o", encryptedPath, "--passphrase", passphrase]).status).toBe(0);
    expect(run(["-d", encryptedPath, "-o", output, "--passphrase", passphrase]).status).toBe(0);
    expect(readFileSync(output)).toEqual(Buffer.from([0, 1, 2, 255]));
  });

  test("uses passphrase file", () => {
    const dir = mkdtempSync(join(tmpdir(), "yamakawa-"));
    const passfile = join(dir, "pass.txt");
    writeFileSync(passfile, `${passphrase}\n`);
    const encrypted = run(["--passphrase-file", passfile], "hello");
    const decrypted = run(["--decrypt", "--passphrase-file", passfile], encrypted.stdout);
    expect(decrypted.status).toBe(0);
    expect(decrypted.stdout.toString()).toBe("hello");
  });

  test("uses passphrase env", () => {
    const encrypted = run(["--passphrase-env", "YAMAKAWA_TEST_PASS"], "hello", {
      YAMAKAWA_TEST_PASS: passphrase
    });
    const decrypted = run(["--decrypt", "--passphrase-env", "YAMAKAWA_TEST_PASS"], encrypted.stdout, {
      YAMAKAWA_TEST_PASS: passphrase
    });
    expect(decrypted.status).toBe(0);
    expect(decrypted.stdout.toString()).toBe("hello");
  });

  test("raw emits JSON", () => {
    const encrypted = run(["--raw", "--passphrase", passphrase], "hello");
    expect(encrypted.status).toBe(0);
    expect(JSON.parse(encrypted.stdout.toString())).toMatchObject({ v: 1, alg: "AES-256-GCM" });
  });

  test("refuses to overwrite existing output without force", () => {
    const dir = mkdtempSync(join(tmpdir(), "yamakawa-"));
    const output = join(dir, "out");
    writeFileSync(output, "existing");
    const result = run(["-o", output, "--passphrase", passphrase], "hello");
    expect(result.status).toBe(3);
    expect(readFileSync(output).toString()).toBe("existing");
  });

  test("fails without passphrase source when no terminal is available", () => {
    const result = run([], "hello");
    expect(result.status).toBe(2);
    expect(result.stderr.toString()).toContain("no interactive terminal");
  });

  test("fails when passphrase sources are combined", () => {
    const result = run(["--passphrase", "a", "--passphrase-env", "B"], "hello");
    expect(result.status).toBe(2);
  });

  test("does not write plaintext on decrypt failure", () => {
    const dir = mkdtempSync(join(tmpdir(), "yamakawa-"));
    const output = join(dir, "out");
    const encrypted = run(["--passphrase", passphrase], "secret");
    const stdoutFailure = run(["--decrypt", "--passphrase", "wrong"], encrypted.stdout);
    expect(stdoutFailure.status).toBe(5);
    expect(stdoutFailure.stdout.length).toBe(0);

    const fileFailure = run(["--decrypt", "--passphrase", "wrong", "-o", output], encrypted.stdout);
    expect(fileFailure.status).toBe(5);
    expect(existsSync(output)).toBe(false);
    expect(readdirSync(dir).filter((name) => name.includes(".yamakawa-tmp-"))).toEqual([]);
  });

  test("preserves existing output on decrypt failure with force", () => {
    const dir = mkdtempSync(join(tmpdir(), "yamakawa-"));
    const output = join(dir, "out");
    writeFileSync(output, "existing");
    const encrypted = run(["--passphrase", passphrase], "secret");
    const result = run(["--decrypt", "--passphrase", "wrong", "-o", output, "--force"], encrypted.stdout);
    expect(result.status).toBe(5);
    expect(readFileSync(output).toString()).toBe("existing");
  });
});
