// Whole points, rounded down. The room clock is shared by every mission.
export function missionScore(baseScore: number, durationMs: number, elapsedMs: number, hintPenalty: number) {
  const remainingRatio = Math.max(0, Math.min(1, (durationMs - elapsedMs) / durationMs));
  return Math.max(0, baseScore + Math.floor(500 * remainingRatio) - hintPenalty);
}

export function compareStandings(a: { score: number; solvedCount: number; lastSolvedAt: string | null }, b: { score: number; solvedCount: number; lastSolvedAt: string | null }) {
  return b.score - a.score || b.solvedCount - a.solvedCount
    || (a.lastSolvedAt ? Date.parse(a.lastSolvedAt) : Number.MAX_SAFE_INTEGER)
      - (b.lastSolvedAt ? Date.parse(b.lastSolvedAt) : Number.MAX_SAFE_INTEGER);
}
