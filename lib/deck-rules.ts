export type RideSlot = "grade0" | "grade1" | "grade2" | "grade3" | "crest";
export type TriggerKind = "critical" | "draw" | "front" | "heal" | "over";

export type RuleCard = {
  id: string;
  name: string;
  cardNumber: string;
  type: string | null;
  nation: string | null;
  grade: string | null;
  races: string[];
  triggerType: string | null;
  imageUrl: string | null;
  isPerfectGuard: boolean;
};

export type DeckLine = { card: RuleCard; quantity: number };

export type Restriction = {
  id: string;
  kind: "max_copies" | "no_first_vanguard" | "choice";
  maxCopies: number | null;
  notes: string | null;
  members: { memberNo: number; cardId: string }[];
};

export type Check = {
  id: string;
  label: string;
  status: "ok" | "warning" | "error";
  message: string;
};

export type DeckValidation = {
  status: "valid" | "warning" | "error";
  checks: Check[];
  stats: {
    mainCount: number;
    rideCount: number;
    gCount: number;
    rideRequired: number;
    triggerTotal: number;
    triggers: Record<TriggerKind, number> & { unclassified: number };
  };
};

const RIDE_SLOT_GRADES: Record<Exclude<RideSlot, "crest">, number> = {
  grade0: 0,
  grade1: 1,
  grade2: 2,
  grade3: 3,
};

const TRIGGER_LIMITS: Record<TriggerKind, number> = {
  over: 1,
  heal: 4,
  critical: 8,
  draw: 8,
  front: 8,
};

const TRIGGER_LABELS: Record<TriggerKind, string> = {
  over: "Over Trigger",
  heal: "Heal Trigger",
  critical: "Critical Trigger",
  draw: "Draw Trigger",
  front: "Front Trigger",
};

export function triggerKind(card: RuleCard): TriggerKind | null {
  const kind = card.triggerType?.replace(/\s*trigger\s*$/i, "").trim().toLowerCase();
  return kind === "critical" ||
    kind === "draw" ||
    kind === "front" ||
    kind === "heal" ||
    kind === "over"
    ? kind
    : null;
}

export function gradeNumber(card: RuleCard): number | null {
  const match = card.grade?.match(/\d+/);
  return match ? Number(match[0]) : null;
}

export function isGUnit(card: RuleCard): boolean {
  return card.type === "G Unit";
}

export function isTrigger(card: RuleCard): boolean {
  return card.triggerType !== null || card.type === "Trigger Order";
}

export function isUnit(card: RuleCard): boolean {
  return card.type === "Normal Unit" || card.type === "Trigger Unit";
}

function nationAllowed(card: RuleCard, deckNation: string): boolean {
  return card.nation === null || card.nation === deckNation;
}

function addCheck(
  checks: Check[],
  id: string,
  label: string,
  status: Check["status"],
  message: string
) {
  checks.push({ id, label, status, message });
}

export function validateDeck(input: {
  nation: string | null;
  main: DeckLine[];
  gDeck: DeckLine[];
  ride: Partial<Record<RideSlot, RuleCard>>;
  restrictions: Restriction[];
}): DeckValidation {
  const checks: Check[] = [];
  const mainCount = input.main.reduce((sum, line) => sum + line.quantity, 0);
  const gCount = input.gDeck.reduce((sum, line) => sum + line.quantity, 0);
  const rideCards = Object.values(input.ride).filter(
    (card): card is RuleCard => Boolean(card)
  );
  const allLines: DeckLine[] = [
    ...input.main,
    ...input.gDeck,
    ...rideCards.map((card) => ({ card, quantity: 1 })),
  ];

  if (mainCount === 50) {
    addCheck(checks, "main_count", "Main Deck", "ok", "50 carte su 50.");
  } else if (mainCount < 50) {
    addCheck(
      checks,
      "main_count",
      "Main Deck",
      "warning",
      `${mainCount} carte su 50: ne mancano ${50 - mainCount}.`
    );
  } else {
    addCheck(
      checks,
      "main_count",
      "Main Deck",
      "error",
      `${mainCount} carte su 50: rimuovine ${mainCount - 50}.`
    );
  }

  const misplacedGUnits = input.main
    .filter((line) => isGUnit(line.card))
    .map((line) => line.card.name);
  const nonGUnits = input.gDeck
    .filter((line) => !isGUnit(line.card))
    .map((line) => line.card.name);
  const gDeckProblems = [
    ...(gCount > 16 ? [`${gCount} carte su un massimo di 16`] : []),
    ...(misplacedGUnits.length
      ? [`G Unit nel Main Deck: ${[...new Set(misplacedGUnits)].join(", ")}`]
      : []),
    ...(nonGUnits.length
      ? [`Carte non G Unit nel G Deck: ${[...new Set(nonGUnits)].join(", ")}`]
      : []),
  ];
  addCheck(
    checks,
    "g_deck",
    "G Deck",
    gDeckProblems.length ? "error" : "ok",
    gDeckProblems.length
      ? gDeckProblems.join("; ") + "."
      : `${gCount} carte su un massimo di 16.`
  );

  if (!input.nation) {
    addCheck(checks, "nation", "Nation", "warning", "Seleziona la Nation del Deck.");
  } else {
    const wrongNation = allLines
      .filter((line) => !nationAllowed(line.card, input.nation!))
      .map((line) => line.card.name);
    if (wrongNation.length) {
      addCheck(
        checks,
        "nation",
        "Nation",
        "error",
        `Carte di un'altra Nation: ${[...new Set(wrongNation)].join(", ")}.`
      );
    } else {
      addCheck(checks, "nation", "Nation", "ok", `Carte compatibili con ${input.nation}.`);
    }
  }

  const rideMissing: string[] = [];
  const rideProblems: string[] = [];
  for (const [slot, grade] of Object.entries(RIDE_SLOT_GRADES) as [
    Exclude<RideSlot, "crest">,
    number,
  ][]) {
    const card = input.ride[slot];
    if (!card) {
      rideMissing.push(`Grade ${grade}`);
      continue;
    }
    if (!isUnit(card)) rideProblems.push(`${card.name}: deve essere un'unità`);
    if (gradeNumber(card) !== grade) {
      rideProblems.push(`${card.name}: deve essere di Grade ${grade}`);
    }
    if (input.nation && !nationAllowed(card, input.nation)) {
      rideProblems.push(`${card.name}: Nation non compatibile`);
    }
  }

  const crest = input.ride.crest;
  if (!crest) {
    rideMissing.push("Ride Deck Crest");
  } else {
    if (crest.type !== "Ride Deck Crest") {
      rideProblems.push(`${crest.name}: deve essere un Ride Deck Crest`);
    }
    if (input.nation && !nationAllowed(crest, input.nation)) {
      rideProblems.push(`${crest.name}: Nation non compatibile`);
    }
  }

  if (rideProblems.length) {
    addCheck(checks, "ride_deck", "Ride Deck", "error", rideProblems.join("; ") + ".");
  } else if (rideMissing.length) {
    addCheck(
      checks,
      "ride_deck",
      "Ride Deck",
      "warning",
      `Slot vuoti: ${rideMissing.join(", ")}.`
    );
  } else {
    addCheck(checks, "ride_deck", "Ride Deck", "ok", "I cinque slot sono completi.");
  }

  const triggers: DeckValidation["stats"]["triggers"] = {
    critical: 0,
    draw: 0,
    front: 0,
    heal: 0,
    over: 0,
    unclassified: 0,
  };
  let triggerTotal = 0;
  for (const line of input.main) {
    if (!isTrigger(line.card)) continue;
    triggerTotal += line.quantity;
    const kind = triggerKind(line.card);
    if (kind) triggers[kind] += line.quantity;
    else triggers.unclassified += line.quantity;
  }

  if (triggerTotal === 16) {
    addCheck(checks, "trigger_total", "Trigger totali", "ok", "16 trigger su 16.");
  } else if (triggerTotal < 16) {
    addCheck(
      checks,
      "trigger_total",
      "Trigger totali",
      "warning",
      `${triggerTotal} trigger su 16: ne mancano ${16 - triggerTotal}.`
    );
  } else {
    addCheck(
      checks,
      "trigger_total",
      "Trigger totali",
      "error",
      `${triggerTotal} trigger su 16: riducili di ${triggerTotal - 16}.`
    );
  }

  for (const kind of Object.keys(TRIGGER_LIMITS) as TriggerKind[]) {
    const count = triggers[kind];
    const limit = TRIGGER_LIMITS[kind];
    addCheck(
      checks,
      `trigger_${kind}`,
      TRIGGER_LABELS[kind],
      count > limit ? "error" : "ok",
      `${count} su un massimo di ${limit}.`
    );
  }
  if (triggers.unclassified) {
    addCheck(
      checks,
      "trigger_unclassified",
      "Trigger non classificati",
      "warning",
      `${triggers.unclassified} Trigger Order contano nel totale, ma non hanno una categoria riconosciuta.`
    );
  }

  const copiesByName = new Map<string, { name: string; count: number }>();
  const copiesById = new Map<string, number>();
  const nameById = new Map<string, string>();
  for (const line of allLines) {
    const nameKey = line.card.name.trim().toLocaleLowerCase();
    const named = copiesByName.get(nameKey) ?? { name: line.card.name, count: 0 };
    named.count += line.quantity;
    copiesByName.set(nameKey, named);
    copiesById.set(line.card.id, (copiesById.get(line.card.id) ?? 0) + line.quantity);
    nameById.set(line.card.id, line.card.name);
  }
  const overCopies = [...copiesByName.values()].filter((entry) => entry.count > 4);
  addCheck(
    checks,
    "copies",
    "Copie per nome",
    overCopies.length ? "error" : "ok",
    overCopies.length
      ? overCopies.map((entry) => `${entry.name}: ${entry.count} copie (massimo 4)`).join("; ") + "."
      : "Massimo 4 copie per nome carta, tra Main Deck, Ride Deck e G Deck."
  );

  const restrictionErrors: string[] = [];
  for (const restriction of input.restrictions) {
    if (restriction.kind === "max_copies") {
      const count = restriction.members.reduce(
        (sum, member) => sum + (copiesById.get(member.cardId) ?? 0),
        0
      );
      const limit = restriction.maxCopies ?? 0;
      if (count > limit) {
        const name =
          restriction.members
            .map((member) => nameById.get(member.cardId))
            .find(Boolean) ?? "Carta limitata";
        restrictionErrors.push(
          limit === 0
            ? `${name} è vietata`
            : `${name}: massimo ${limit} ${limit === 1 ? "copia" : "copie"} (ne hai ${count})`
        );
      }
    } else if (restriction.kind === "no_first_vanguard") {
      const firstVanguard = input.ride.grade0;
      if (
        firstVanguard &&
        restriction.members.some((member) => member.cardId === firstVanguard.id)
      ) {
        restrictionErrors.push(`${firstVanguard.name} non può essere il first vanguard`);
      }
    } else {
      const usedMembers = new Map<number, string>();
      for (const member of restriction.members) {
        if ((copiesById.get(member.cardId) ?? 0) > 0) {
          usedMembers.set(
            member.memberNo,
            nameById.get(member.cardId) ?? "carta della restrizione"
          );
        }
      }
      if (usedMembers.size > 1) {
        const names = [...usedMembers.values()];
        restrictionErrors.push(
          `Choice Restriction: usa una sola tra ${[...new Set(names)].join(", ")}`
        );
      }
    }
  }

  addCheck(
    checks,
    "restrictions",
    "Restrizioni ufficiali",
    restrictionErrors.length ? "error" : "ok",
    restrictionErrors.length
      ? restrictionErrors.join("; ") + "."
      : "Nessuna restrizione ufficiale violata."
  );

  return {
    status: checks.some((check) => check.status === "error")
      ? "error"
      : checks.some((check) => check.status === "warning")
        ? "warning"
        : "valid",
    checks,
    stats: {
      mainCount,
      rideCount: rideCards.length,
      gCount,
      rideRequired: 5,
      triggerTotal,
      triggers,
    },
  };
}