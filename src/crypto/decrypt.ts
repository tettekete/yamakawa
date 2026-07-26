import { createDecipheriv } from "node:crypto";
import { TAG_LENGTH } from "../constants.js";
import { ErrorCode } from "../errors/error-codes.js";
import { YamakawaError } from "../errors/yamakawa-error.js";
import { buildAad } from "../format/aad.js";
import { dearmor } from "../format/armor.js";
import { parseEnvelope } from "../format/validation.js";
import { deriveKey } from "./derive-key.js";

export type DecryptOptions = {
  inputText: string;
  passphrase: Buffer;
};

export type DecryptResult = {
  plaintext: Buffer;
};

export async function decrypt(options: DecryptOptions): Promise<DecryptResult> {
  const decoded = parseEnvelope(dearmor(options.inputText));
  const key = await deriveKey(options.passphrase, decoded.salt, decoded.envelope.kdf);
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, decoded.iv, {
      authTagLength: TAG_LENGTH
    });
    decipher.setAAD(buildAad(decoded.envelope));
    decipher.setAuthTag(decoded.tag);

    let plaintext: Buffer;
    try {
      plaintext = Buffer.concat([decipher.update(decoded.ciphertext), decipher.final()]);
    } catch {
      throw new YamakawaError(
        "Decryption failed. The passphrase may be incorrect, or the encrypted data may be damaged.",
        ErrorCode.DecryptionFailed
      );
    }
    return { plaintext };
  } finally {
    key.fill(0);
  }
}
