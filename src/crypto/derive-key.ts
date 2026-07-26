import { scrypt } from "node:crypto";
import { SCRYPT_KEY_LENGTH } from "../constants.js";

export async function deriveKey(
  passphrase: Buffer,
  salt: Buffer,
  params: { n: number; r: number; p: number }
): Promise<Buffer> {
  const maxmem = 128 * params.n * params.r + 64 * 1024 * 1024;
  return await new Promise<Buffer>((resolve, reject) => {
    scrypt(
      passphrase,
      salt,
      SCRYPT_KEY_LENGTH,
      { N: params.n, r: params.r, p: params.p, maxmem },
      (error, key) => {
        if (error !== null) {
          reject(error);
          return;
        }
        resolve(Buffer.from(key));
      }
    );
  });
}
