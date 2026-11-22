declare module 'pokersolver' {
  interface SolvedHand {
    rank: number;
    name: string;
    descr: string;
  }
  const pokersolver: {
    Hand: {
      solve(cards: string[]): SolvedHand;
      winners(hands: SolvedHand[]): SolvedHand[];
    };
  };
  export default pokersolver;
}
