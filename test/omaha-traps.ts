/**
 * Hand-written Omaha cases where reading the cards like Hold'em gives the wrong answer: a hand is
 * exactly two hole cards plus exactly three board cards. Shared by the unit tests and
 * `npm run verify:omaha`. Expected answers are worked out by hand.
 */

/** `[hole cards, board, expected description, why]`. */
export const OMAHA_TRAPS: ReadonlyArray<readonly [hole: string, board: string, expected: string, why: string]> = [
  ['Ah Ac Kd Qs', 'Kh 9h 6h 2h 3c', 'Pair of Aces', 'four hearts on the board and one in the hand is not a flush'],
  ['Ah Kh Qh Jh', 'Th 3h 2h 8c 9d', 'Flush, Ace-high', 'four suited hole cards: only two of them play (no royal flush)'],
  ['Ac Qd 8h 4s', 'Ks Kd Kh Kc 2d', 'Three of a Kind, Kings', 'quads on the board: only three board cards play'],
  ['As Ad Kc Qd', '9c 9d 9h 9s 2d', 'Full House, Nines full of Aces', 'quads on the board with a pocket pair'],
  ['As Qd Jc Tc', 'Ks Kd Kh 7c 7d', 'Three of a Kind, Kings', 'a full house on the board does not play'],
  ['9s Ah Ad Qc', '5c 6d 7h 8c Ks', 'Pair of Aces', 'four to a straight on the board and one card in the hand is not a straight'],
  ['8s 4d Ah Ad', '5c 6d 7h Kc 2s', 'Straight, Eight-high', 'a straight with exactly two hole cards'],
  ['Ac 2d Kh Ks', '3c 4d 5h Qs Jd', 'Straight, Five-high', 'the wheel, A-2 in the hand'],
  ['2c 3d 4s 5c', 'Ah Kh Qh Jh Th', 'High Card, Ace', 'a royal flush on the board does not play'],
  ['Tc 6d Ah Ad', '9s 8d 7c 2h', 'Straight, Ten-high', 'on the turn'],
  ['Ah Kh 7c 7d', 'Qh Jh 2h', 'Flush, Ace-high', 'on the flop'],
  ['Ah Kh Qh Jh Th', '2c 3d 4s 9h 8h', 'High Card, Ace', 'five-card Omaha: five hearts in the hand, two on the board'],
  ['As Ad Ac Ah Kd Kc', 'Ks 7d 2c 3h 4s', 'Three of a Kind, Kings', 'six-card Omaha: four aces in the hand play as a pair'],
];

/** `[hand a, hand b, board, expected winner: 1 = a, -1 = b, 0 = split]`. */
export const OMAHA_SHOWDOWN_TRAPS: ReadonlyArray<readonly [a: string, b: string, board: string, expected: -1 | 0 | 1]> = [
  ['Ah 2c 3d 4s', '5h 6h 8c 9d', 'Kh Qh Jh Th 7c', -1], // one heart is no flush; two hearts make one
  ['As Ad Kc Qd', '2c 2h 3s 4s', '9c 9d 9h 9s 2d', 1], // nines full of aces beat nines full of deuces
  ['As Kd 3c 4c', 'Ac Kh 3d 4d', 'Qs Jh Tc 7s 2h', 0], // the same Broadway straight
];
