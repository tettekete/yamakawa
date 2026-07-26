import { createCipheriv, randomBytes } from "node:crypto";
import {
  ALGORITHM,
  IV_LENGTH,
  KDF_NAME,
  SALT_LENGTH,
  SCRYPT_N,
  SCRYPT_P,
  SCRYPT_R,
  TAG_LENGTH
} from "../constants.js";
import { buildAad } from "../format/aad.js";
import { armor } from "../format/armor.js";
import { encodeBase64Url } from "../format/base64url.js";
import type { EncryptedEnvelopeV1, EnvelopeMetadataV1 } from "../format/envelope.js";
import { deriveKey } from "./derive-key.js";

export type EncryptOptions = {
  plaintext: Buffer;
  passphrase: Buffer;
  raw?: boolean;
};

export type EncryptResult = {
  envelope: EncryptedEnvelopeV1;
  text: string;
};

export async function encrypt(options: EncryptOptions): Promise<EncryptResult> {
  const salt = randomBytes(SALT_LENGTH);
  const iv = randomBytes(IV_LENGTH);
  const saltText = encodeBase64Url(salt);
  const ivText = encodeBase64Url(iv);

  const metadata: EnvelopeMetadataV1 = {
    v: 1,
    alg: ALGORITHM,
    kdf: { name: KDF_NAME, n: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, salt: saltText },
    iv: ivText
  };

  const key = await deriveKey(options.passphrase, salt, metadata.kdf);
  try {
    const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: TAG_LENGTH });
    cipher.setAAD(buildAad(metadata));
    const ciphertext = Buffer.concat([cipher.update(options.plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    const envelope: EncryptedEnvelopeV1 = {
      ...metadata,
      ct: encodeBase64Url(ciphertext),
      tag: encodeBase64Url(tag)
    };
    const json = JSON.stringify(envelope);
    return { envelope, text: options.raw === true ? `${json}\n` : armor(json) };
  } finally {
    key.fill(0);
  }
}
