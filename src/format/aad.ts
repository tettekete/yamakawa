import type { EnvelopeMetadataV1 } from "./envelope.js";

export function buildAad(metadata: EnvelopeMetadataV1): Buffer {
  return Buffer.from(
    [
      "YAMAKAWA",
      `v=${metadata.v}`,
      `alg=${metadata.alg}`,
      `kdf=${metadata.kdf.name}`,
      `n=${metadata.kdf.n}`,
      `r=${metadata.kdf.r}`,
      `p=${metadata.kdf.p}`,
      `salt=${metadata.kdf.salt}`,
      `iv=${metadata.iv}`
    ].join("\0"),
    "utf8"
  );
}
