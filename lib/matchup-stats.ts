export type Outcome = "won" | "lost";
export type TurnOrder = "first" | "second";

export type MatchRecord = {
  id: string;
  versionId: string;
  matchupId: string;
  playedAt: string; // ISO 8601 in UTC
  diceResult: Outcome;
  turnOrder: TurnOrder;
  result: Outcome;
  opponentName: string | null;
  eventName: string | null;
};

// Matrice: grigio sotto 5 match, rosso sotto 45%, giallo da 45% a 54,99%, verde da 55%.
export const MIN_MATCHES = 5;
export const UNFAVORABLE_BELOW = 45;
export const FAVORABLE_FROM = 55;
export const TREND_LAST_MATCHES = 20;

export type Split = { total: number; wins: number; winRate: number | null };

export type MatchSummary = {
  total: number;
  wins: number;
  losses: number;
  winRate: number | null;
  lossRate: number | null;
  diceWins: number;
  diceLosses: number;
  diceWinRate: number | null;
  first: Split;
  second: Split;
};

export type MatrixTone = "insufficient" | "unfavorable" | "even" | "favorable";

export type TrendPeriod = "all" | "30d" | "90d" | "last20";

export type TrendPoint = {
  index: number;
  id: string;
  playedAt: string;
  result: Outcome;
  wins: number;
  total: number;
  winRate: number;
};

function rate(count: number, total: number): number | null {
  return total > 0 ? (count / total) * 100 : null;
}

function timeOf(match: MatchRecord): number {
  return Date.parse(match.playedAt);
}

export function formatRate(value: number | null): string {
  if (value === null) return "—";
  return `${(Math.round(value * 10) / 10).toString().replace(".", ",")}%`;
}

export function summarize(matches: readonly MatchRecord[]): MatchSummary {
  let wins = 0;
  let diceWins = 0;
  let firstTotal = 0;
  let firstWins = 0;
  let secondTotal = 0;
  let secondWins = 0;

  for (const match of matches) {
    const won = match.result === "won";
    if (won) wins += 1;
    if (match.diceResult === "won") diceWins += 1;
    if (match.turnOrder === "first") {
      firstTotal += 1;
      if (won) firstWins += 1;
    } else {
      secondTotal += 1;
      if (won) secondWins += 1;
    }
  }

  const total = matches.length;
  return {
    total,
    wins,
    losses: total - wins,
    winRate: rate(wins, total),
    lossRate: rate(total - wins, total),
    diceWins,
    diceLosses: total - diceWins,
    diceWinRate: rate(diceWins, total),
    first: { total: firstTotal, wins: firstWins, winRate: rate(firstWins, firstTotal) },
    second: { total: secondTotal, wins: secondWins, winRate: rate(secondWins, secondTotal) },
  };
}

export function matrixTone(summary: Pick<MatchSummary, "total" | "winRate">): MatrixTone {
  if (summary.total < MIN_MATCHES || summary.winRate === null) return "insufficient";
  if (summary.winRate < UNFAVORABLE_BELOW) return "unfavorable";
  if (summary.winRate < FAVORABLE_FROM) return "even";
  return "favorable";
}

export function recentResults(matches: readonly MatchRecord[], count = 10): Outcome[] {
  return [...matches]
    .sort((a, b) => timeOf(b) - timeOf(a) || b.id.localeCompare(a.id))
    .slice(0, count)
    .map((match) => match.result);
}

export function lastPlayedAt(matches: readonly MatchRecord[]): string | null {
  let best: MatchRecord | null = null;
  for (const match of matches) {
    if (best === null || timeOf(match) > timeOf(best)) best = match;
  }
  return best ? best.playedAt : null;
}

export function filterPeriod(
  matches: readonly MatchRecord[],
  period: TrendPeriod,
  now: number
): MatchRecord[] {
  if (period === "all") return [...matches];
  if (period === "last20") {
    return [...matches]
      .sort((a, b) => timeOf(b) - timeOf(a) || b.id.localeCompare(a.id))
      .slice(0, TREND_LAST_MATCHES);
  }
  const days = period === "30d" ? 30 : 90;
  const from = now - days * 24 * 60 * 60 * 1000;
  return matches.filter((match) => timeOf(match) >= from);
}

// Win rate cumulativo calcolato sui soli match passati, in ordine cronologico.
export function cumulativeSeries(matches: readonly MatchRecord[]): TrendPoint[] {
  const ordered = [...matches].sort(
    (a, b) => timeOf(a) - timeOf(b) || a.id.localeCompare(b.id)
  );
  let wins = 0;
  return ordered.map((match, position) => {
    if (match.result === "won") wins += 1;
    const total = position + 1;
    return {
      index: total,
      id: match.id,
      playedAt: match.playedAt,
      result: match.result,
      wins,
      total,
      winRate: (wins / total) * 100,
    };
  });
}