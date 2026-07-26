import { describe, expect, test } from "vitest";
import { decrypt, encrypt } from "../../src/index.js";
import { dearmor } from "../../src/format/armor.js";
import { parseEnvelope } from "../../src/format/validation.js";

const passphrase = Buffer.from("correct horse battery staple");

async function roundTrip(data: Buffer): Promise<Buffer> {
  const encrypted = await encrypt({ plaintext: data, passphrase: Buffer.from(passphrase) });
  const decrypted = await decrypt({ inputText: encrypted.text, passphrase: Buffer.from(passphrase) });
  return decrypted.plaintext;
}

function flipBase64UrlByte(value: string): string {
  const buffer = Buffer.from(value, "base64url");
  buffer[0] = (buffer[0] ?? 0) ^ 1;
  return buffer.toString("base64url");
}

async function encryptedEnvelope(): Promise<Record<string, unknown>> {
  const encrypted = await encrypt({ plaintext: Buffer.from("secret"), passphrase: Buffer.from(passphrase), raw: true });
  return JSON.parse(encrypted.text) as Record<string, unknown>;
}

describe("crypto round trips", () => {
  test.each([
    ["ASCII text", Buffer.from("hello")],
    ["Japanese text", Buffer.from("こんにちは、山川")],
    ["LF text", Buffer.from("a\nb\n")],
    ["CRLF text", Buffer.from("a\r\nb\r\n")],
    ["empty input", Buffer.alloc(0)],
    ["NUL byte", Buffer.from([0, 1, 2, 0, 255])],
    ["binary input", Buffer.from(Array.from({ length: 256 }, (_, index) => index))]
  ])("%s", async (_name, data) => {
    await expect(roundTrip(data)).resolves.toEqual(data);
  });

  test("same plaintext and passphrase encrypt to different ciphertexts", async () => {
    const first = await encrypt({ plaintext: Buffer.from("same"), passphrase: Buffer.from(passphrase) });
    const second = await encrypt({ plaintext: Buffer.from("same"), passphrase: Buffer.from(passphrase) });
    expect(first.text).not.toBe(second.text);
    await expect(decrypt({ inputText: first.text, passphrase: Buffer.from(passphrase) })).resolves.toMatchObject({
      plaintext: Buffer.from("same")
    });
    await expect(decrypt({ inputText: second.text, passphrase: Buffer.from(passphrase) })).resolves.toMatchObject({
      plaintext: Buffer.from("same")
    });
  });

  test("raw output is valid JSON envelope", async () => {
    const encrypted = await encrypt({ plaintext: Buffer.from("hello"), passphrase: Buffer.from(passphrase), raw: true });
    expect(() => parseEnvelope(encrypted.text)).not.toThrow();
    expect(JSON.parse(encrypted.text)).toMatchObject({ v: 1, alg: "AES-256-GCM" });
  });
});

describe("tamper detection", () => {
  test.each(["ct", "tag", "iv"] as const)("rejects modified %s", async (field) => {
    const envelope = await encryptedEnvelope();
    envelope[field] = flipBase64UrlByte(envelope[field] as string);
    await expect(
      decrypt({ inputText: JSON.stringify(envelope), passphrase: Buffer.from(passphrase) })
    ).rejects.toThrow(/Decryption failed/);
  });

  test("rejects modified salt", async () => {
    const envelope = await encryptedEnvelope();
    const kdf = envelope.kdf as Record<string, unknown>;
    kdf.salt = flipBase64UrlByte(kdf.salt as string);
    await expect(
      decrypt({ inputText: JSON.stringify(envelope), passphrase: Buffer.from(passphrase) })
    ).rejects.toThrow(/Decryption failed/);
  });

  test("rejects modified scrypt parameter", async () => {
    const envelope = await encryptedEnvelope();
    const kdf = envelope.kdf as Record<string, unknown>;
    kdf.n = 65536;
    await expect(
      decrypt({ inputText: JSON.stringify(envelope), passphrase: Buffer.from(passphrase) })
    ).rejects.toThrow(/Decryption failed/);
  });

  test("rejects wrong passphrase without plaintext", async () => {
    const encrypted = await encrypt({ plaintext: Buffer.from("secret"), passphrase: Buffer.from(passphrase) });
    await expect(decrypt({ inputText: encrypted.text, passphrase: Buffer.from("wrong") })).rejects.toThrow(
      /Decryption failed/
    );
  });
});

describe("format validation", () => {
  test("rejects armor begin line missing", async () => {
    const encrypted = await encrypt({ plaintext: Buffer.from("hello"), passphrase: Buffer.from(passphrase) });
    await expect(decrypt({ inputText: encrypted.text.replace(/^.*\n/, ""), passphrase })).rejects.toThrow(
      /missing begin/
    );
  });

  test("rejects armor end line missing", async () => {
    const encrypted = await encrypt({ plaintext: Buffer.from("hello"), passphrase: Buffer.from(passphrase) });
    await expect(
      decrypt({ inputText: encrypted.text.replace(/\n-----END YAMAKAWA MESSAGE-----\n$/, ""), passphrase })
    ).rejects.toThrow(/missing end/);
  });

  test.each([
    ["invalid Base64URL", '{"v":1,"alg":"AES-256-GCM","kdf":{"name":"scrypt","n":131072,"r":8,"p":1,"salt":"***"},"iv":"","ct":"","tag":""}'],
    ["invalid JSON", "{not json"],
    ["missing field", '{"v":1,"alg":"AES-256-GCM","kdf":{"name":"scrypt","n":131072,"r":8,"p":1,"salt":""},"iv":"","ct":""}'],
    ["wrong field type", '{"v":1,"alg":"AES-256-GCM","kdf":{"name":"scrypt","n":"131072","r":8,"p":1,"salt":""},"iv":"","ct":"","tag":""}'],
    ["unsupported version", '{"v":2,"alg":"AES-256-GCM","kdf":{"name":"scrypt","n":131072,"r":8,"p":1,"salt":""},"iv":"","ct":"","tag":""}'],
    ["unsupported algorithm", '{"v":1,"alg":"AES-256-CBC","kdf":{"name":"scrypt","n":131072,"r":8,"p":1,"salt":""},"iv":"","ct":"","tag":""}'],
    ["scrypt limit", '{"v":1,"alg":"AES-256-GCM","kdf":{"name":"scrypt","n":2097152,"r":8,"p":1,"salt":""},"iv":"","ct":"","tag":""}']
  ])("rejects %s", async (_name, inputText) => {
    await expect(decrypt({ inputText, passphrase: Buffer.from(passphrase) })).rejects.toThrow();
  });

  test("dearmor accepts valid armor", async () => {
    const encrypted = await encrypt({ plaintext: Buffer.from("hello"), passphrase: Buffer.from(passphrase) });
    expect(() => {
      JSON.parse(dearmor(encrypted.text)) as unknown;
    }).not.toThrow();
  });
});
