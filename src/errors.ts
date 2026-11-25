/** Machine-readable reason attached to every {@link HoldemError}. */
export type HoldemErrorCode =
  | 'INVALID_CARD'
  | 'DUPLICATE_CARD'
  | 'INVALID_HAND_SIZE'
  | 'INVALID_ARGUMENT'
  | 'INVALID_RANGE'
  | 'CARD_NOT_IN_DECK'
  | 'NOT_ENOUGH_CARDS'
  | 'MISSING_SCORE'
  | 'NO_SECURE_RANDOM';

/** The only error type thrown by holdem-core. Check `code` to handle specific failures. */
export class HoldemError extends Error {
  readonly code: HoldemErrorCode;

  constructor(code: HoldemErrorCode, message: string) {
    super(message);
    this.name = 'HoldemError';
    this.code = code;
  }
}
