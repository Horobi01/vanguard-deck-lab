export type ParsedTestHand = {
  kept: boolean;
  initialHand: string[];
  returned: string[];
};

export type TestHandCardInfo = {
  name: string;
  cardNumber: string;
  grade: string | null;
  imageUrl: string | null;
};

export type TestHandGradeEntry = {
  label: string;
  count: number;
  percent: number;
};

export type TestHandCardEntry = {
  cardId: string;
  name: string;
  cardNumber: string;
  imageUrl: string | null;
  hands: number;
  handsPercent: number;
  returned: number;
  returnedPercent: number;
};

export type TestHandStats = {
  total: number;
  kept: number;
  changed: number;
  averageChanged: number;
  grades: TestHandGradeEntry[];
  cards: TestHandCardEntry[];
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseIds(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || !UUID_PATTERN.test(item)) return null;
    ids.push(item);
  }
  return ids;
}

function percent(count: number, total: number): number {
  return total > 0 ? (count / total) * 100 : 0;
}

function gradeOf(info: TestHandCardInfo | undefined): number | null {
  const match = info?.grade?.match(/\d+/);
  return match ? Number(match[0]) : null;
}

// Legge il campo details (jsonb) delle simulazioni manuali; scarta le righe con una forma inattesa.
export function parseTestHands(rows: unknown[]): ParsedTestHand[] {
  const hands: ParsedTestHand[] = [];
  for (const row of rows) {
    if (!isRecord(row) || !isRecord(row.mulligan) || typeof row.mulligan.kept !== "boolean") {
      continue;
    }
    const initialHand = parseIds(row.initialHand);
    const returned = parseIds(row.mulligan.returned);
    if (!initialHand || !returned) continue;
    hands.push({ kept: row.mulligan.kept, initialHand, returned });
  }
  return hands;
}

export function computeTestHandStats(
  hands: ParsedTestHand[],
  cards: Map<string, TestHandCardInfo>
): TestHandStats {
  const total = hands.length;
  const kept = hands.filter((hand) => hand.kept).length;
  const returnedTotal = hands.reduce((sum, hand) => sum + hand.returned.length, 0);

  const gradeHands: Record<1 | 2 | 3, number> = { 1: 0, 2: 0, 3: 0 };
  const perCard = new Map<string, { hands: number; seen: number; returned: number }>();

  for (const hand of hands) {
    const grades = new Set<number>();
    const copiesInHand = new Map<string, number>();
    for (const id of hand.initialHand) {
      copiesInHand.set(id, (copiesInHand.get(id) ?? 0) + 1);
      const grade = gradeOf(cards.get(id));
      if (grade !== null) grades.add(grade);
    }
    for (const grade of [1, 2, 3] as const) {
      if (grades.has(grade)) gradeHands[grade] += 1;
    }
    for (const [id, copies] of copiesInHand) {
      const entry = perCard.get(id) ?? { hands: 0, seen: 0, returned: 0 };
      entry.hands += 1;
      entry.seen += copies;
      perCard.set(id, entry);
    }
    for (const id of hand.returned) {
      const entry = perCard.get(id) ?? { hands: 0, seen: 0, returned: 0 };
      entry.returned += 1;
      perCard.set(id, entry);
    }
  }

  const cardEntries: TestHandCardEntry[] = [];
  for (const [cardId, entry] of perCard) {
    const info = cards.get(cardId);
    if (!info) continue;
    cardEntries.push({
      cardId,
      name: info.name,
      cardNumber: info.cardNumber,
      imageUrl: info.imageUrl,
      hands: entry.hands,
      handsPercent: percent(entry.hands, total),
      returned: entry.returned,
      returnedPercent: percent(entry.returned, entry.seen),
    });
  }
  cardEntries.sort(
    (a, b) => b.hands - a.hands || b.returned - a.returned || a.name.localeCompare(b.name)
  );

  return {
    total,
    kept,
    changed: total - kept,
    averageChanged: total > 0 ? returnedTotal / total : 0,
    grades: ([1, 2, 3] as const).map((grade) => ({
      label: `Grade ${grade}`,
      count: gradeHands[grade],
      percent: percent(gradeHands[grade], total),
    })),
    cards: cardEntries,
  };
}