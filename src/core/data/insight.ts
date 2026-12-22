/** The whole of what one vocation may lend another. Small, capped, and never a gate. */
export const INSIGHT_CAP = 0.1;
export const INSIGHT = {
  /** A physician knows which roots are poison and how a channel swells. */
  medicineToAlchemy: { from: 'medicine', to: 'alchemy', per: 0.001, cap: INSIGHT_CAP, what: 'less toxicity in finished pills' },
  /** A furnace teaches patience with herbs, not with people. */
  alchemyToMedicine: { from: 'alchemy', to: 'medicine', per: 0.0004, cap: 0.04, what: 'slightly better use of herbs' },
} as const;
export const lend = (k: keyof typeof INSIGHT, skill: number): number => {
  const row = INSIGHT[k];
  return Math.min(row.cap, Math.max(0, skill) * row.per);
};
