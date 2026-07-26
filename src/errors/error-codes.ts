export const ErrorCode = {
  General: 1,
  CliUsage: 2,
  Io: 3,
  Format: 4,
  DecryptionFailed: 5,
  Unsupported: 6,
  Interrupted: 130
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];
