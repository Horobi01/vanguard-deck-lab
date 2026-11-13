import {
  gradeNumber,
  isTrigger,
  isUnit,
  triggerKind,
  type DeckLine,
  type RideSlot,
  type RuleCard,
  type TriggerKind,
} from "@/lib/deck-rules";

export type DistributionEntry = {
  key: string;
  label: string;
  count: number;
  percent: number;
};

export type FrequencyEntry = {
  cardId: string;
  name: string;
  cardNumber: string;
  quantity: number;
  percent: number;
};

export type DeckAnalytics = {
  mainTotal: number;
  rideTotal: number;
  grades: DistributionEntry[];
  types: DistributionEntry[];
  unitsAndOrders: DistributionEntry[];
  triggers: DistributionEntry[];
  triggerTotal: number;
  perfectGuards: number;
  frequency: FrequencyEntry[];
};

const TRIGGER_ORDER: TriggerKind[] = ["critical", "draw", "front", "heal", "over"];

const TRIGGER_LABELS: Record<TriggerKind | "unclassified", string> = {
  critical: "Critical",
  draw: "Draw",
  front: "Front",
  heal: "Heal",
  over: "Over",
  unclassified: "Non classificati",
};

export function percentOf(count: number, total: number): number {
  return total > 0 ? (count / total) * 100 : 0;
}

function isOrder(card: RuleCard): boolean {
  return card.type !== null && /order$/i.test(card.type);
}

export function computeDeckAnalytics(input: {
  main: readonly DeckLine[];
  ride: Partial<Record<RideSlot, RuleCard>>;
}): DeckAnalytics {
  const mainTotal = input.main.reduce((sum, line) => sum + line.quantity, 0);
  const rideTotal = Object.values(input.ride).filter(Boolean).length;

  const entry = (key: string, label: string, count: number): DistributionEntry => ({
    key,
    label,
    count,
    percent: percentOf(count, mainTotal),
  });

  const gradeCounts = new Map<number | null, number>();
  const typeCounts = new Map<string, number>();
  const triggerCounts: Record<TriggerKind | "unclassified", number> = {
    critical: 0,
    draw: 0,
    front: 0,
    heal: 0,
    over: 0,
    unclassified: 0,
  };
  let units = 0;
  let orders = 0;
  let other = 0;
  let triggerTotal = 0;
  let perfectGuards = 0;

  for (const { card, quantity } of input.main) {
    const grade = gradeNumber(card);
    gradeCounts.set(grade, (gradeCounts.get(grade) ?? 0) + quantity);

    const typeKey = card.type ?? "Tipo non indicato";
    typeCounts.set(typeKey, (typeCounts.get(typeKey) ?? 0) + quantity);

    if (isUnit(card)) units += quantity;
    else if (isOrder(card)) orders += quantity;
    else other += quantity;

    if (isTrigger(card)) {
      triggerTotal += quantity;
      triggerCounts[triggerKind(card) ?? "unclassified"] += quantity;
    }

    if (card.isPerfectGuard) perfectGuards += quantity;
  }

  const gradeNumbers = new Set<number>([0, 1, 2, 3]);
  for (const key of gradeCounts.keys()) {
    if (key !== null) gradeNumbers.add(key);
  }
  const grades = [...gradeNumbers]
    .sort((a, b) => a - b)
    .map((value) => entry(`grade-${value}`, `Grade ${value}`, gradeCounts.get(value) ?? 0));
  const withoutGrade = gradeCounts.get(null) ?? 0;
  if (withoutGrade > 0) grades.push(entry("grade-none", "Senza grade", withoutGrade));

  const types = [...typeCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([label, count]) => entry(`type-${label}`, label, count));

  const unitsAndOrders = [entry("unit", "Unit", units), entry("order", "Order", orders)];
  if (other > 0) unitsAndOrders.push(entry("other", "Altro", other));

  const triggers = TRIGGER_ORDER.map((kind) =>
    entry(kind, TRIGGER_LABELS[kind], triggerCounts[kind])
  );
  if (triggerCounts.unclassified > 0) {
    triggers.push(entry("unclassified", TRIGGER_LABELS.unclassified, triggerCounts.unclassified));
  }

  const frequency = [...input.main]
    .sort(
      (a, b) => b.quantity - a.quantity || a.card.name.localeCompare(b.card.name)
    )
    .map(({ card, quantity }) => ({
      cardId: card.id,
      name: card.name,
      cardNumber: card.cardNumber,
      quantity,
      percent: percentOf(quantity, mainTotal),
    }));

  return {
    mainTotal,
    rideTotal,
    grades,
    types,
    unitsAndOrders,
    triggers,
    triggerTotal,
    perfectGuards,
    frequency,
  };
}