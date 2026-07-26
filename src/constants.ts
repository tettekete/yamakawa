export const VERSION = "0.1.0";

export const ARMOR_BEGIN = "-----BEGIN YAMAKAWA MESSAGE-----";
export const ARMOR_END = "-----END YAMAKAWA MESSAGE-----";

export const ALGORITHM = "AES-256-GCM";
export const KDF_NAME = "scrypt";

export const SCRYPT_N = 131072;
export const SCRYPT_R = 8;
export const SCRYPT_P = 1;
export const SCRYPT_KEY_LENGTH = 32;
export const SCRYPT_MAX_N = 1048576;
export const SCRYPT_MAX_R = 32;
export const SCRYPT_MAX_P = 16;

export const SALT_LENGTH = 16;
export const IV_LENGTH = 12;
export const TAG_LENGTH = 16;
export const MAX_INPUT_SIZE = 64 * 1024 * 1024;

export const CLI_PASSPHRASE_WARNING =
  "Warning: Supplying a passphrase on the command line may expose it through shell history or the process list.";
