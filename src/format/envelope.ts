export type EnvelopeMetadataV1 = {
  v: 1;
  alg: "AES-256-GCM";
  kdf: {
    name: "scrypt";
    n: number;
    r: number;
    p: number;
    salt: string;
  };
  iv: string;
};

export type EncryptedEnvelopeV1 = EnvelopeMetadataV1 & {
  ct: string;
  tag: string;
};
