export function getFootballFieldPosition(situation) {
  const yardLine = Number(situation?.yardLine);
  if (situation?.yardLine == null || !Number.isFinite(yardLine)) return null;
  return Math.max(0, Math.min(100, 100 - yardLine));
}
