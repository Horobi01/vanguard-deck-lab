"use client";

import { useEffect, useState, useTransition } from "react";
import { saveTestHandAction } from "@/app/(app)/test-hand/actions";

export type SimCard = {
  id: string;
  name: string;
  cardNumber: string;
  imageUrl: string | null;
  quantity: number;
};

type Copy = { uid: string; card: SimCard };

type Mulligan = { kept: boolean; returned: Copy[]; drawn: Copy[] };

type Sim = {
  deck: Copy[];
  hand: Copy[];
  initialHand: Copy[];
  phase: "mulligan" | "playing";
  mulligan: Mulligan | null;
  draws: Copy[];
  saved: boolean;
};

const HAND_SIZE = 5;

// Intero uniforme in [0, max) senza bias, da crypto.getRandomValues.
function randomInt(max: number): number {
  const limit = Math.floor(0x100000000 / max) * max;
  const buffer = new Uint32Array(1);
  do {
    crypto.getRandomValues(buffer);
  } while (buffer[0] >= limit);
  return buffer[0] % max;
}

// Fisher-Yates: restituisce una copia mescolata.
function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function createSimulation(cards: SimCard[]): Sim {
  const copies: Copy[] = cards.flatMap((card) =>
    Array.from({ length: card.quantity }, (_, index) => ({
      uid: `${card.id}:${index}`,
      card,
    }))
  );
  const shuffled = shuffle(copies);
  const hand = shuffled.slice(0, HAND_SIZE);
  return {
    deck: shuffled.slice(HAND_SIZE),
    hand,
    initialHand: hand,
    phase: "mulligan",
    mulligan: null,
    draws: [],
    saved: false,
  };
}

export default function TestHandSimulator({
  deckId,
  versionId,
  cards,
}: {
  deckId: string;
  versionId: string;
  cards: SimCard[];
}) {
  const [sim, setSim] = useState<Sim | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [saveError, setSaveError] = useState("");
  const [saving, startSaving] = useTransition();

  // La prima mescolata avviene nel browser, dopo il montaggio, per evitare differenze con il render del server.
  useEffect(() => {
    setSim((current) => current ?? createSimulation(cards));
  }, [cards]);

  if (!sim) {
    return <p className="vdl-search-prompt">Preparazione del mazzo...</p>;
  }

  const inMulligan = sim.phase === "mulligan";
  const canDraw = !inMulligan && !sim.saved && !saving && sim.deck.length > 0;
  const canSave = !inMulligan && !sim.saved && !saving;

  function reset() {
    setSim(createSimulation(cards));
    setSelected([]);
    setSaveError("");
  }

  function toggleSelected(uid: string) {
    setSelected((current) =>
      current.includes(uid) ? current.filter((item) => item !== uid) : [...current, uid]
    );
  }

  function keepHand() {
    setSim((current) =>
      current && current.phase === "mulligan"
        ? { ...current, phase: "playing", mulligan: { kept: true, returned: [], drawn: [] } }
        : current
    );
    setSelected([]);
  }

  function confirmMulligan() {
    if (!sim || sim.phase !== "mulligan") return;
    if (selected.length === 0) {
      keepHand();
      return;
    }
    const returned = sim.hand.filter((copy) => selected.includes(copy.uid));
    // Le carte cambiate vanno in fondo al mazzo, si pescano altrettante carte dall'alto, poi si mescola.
    const pool = [...sim.deck, ...returned];
    const drawn = pool.slice(0, returned.length);
    const deck = shuffle(pool.slice(returned.length));
    let nextDrawn = 0;
    const hand = sim.hand.map((copy) =>
      selected.includes(copy.uid) ? drawn[nextDrawn++] : copy
    );
    setSim({
      ...sim,
      hand,
      deck,
      phase: "playing",
      mulligan: { kept: false, returned, drawn },
    });
    setSelected([]);
  }

  function drawCard() {
    setSim((current) => {
      if (
        !current ||
        current.phase !== "playing" ||
        current.saved ||
        current.deck.length === 0
      ) {
        return current;
      }
      const [top, ...rest] = current.deck;
      return {
        ...current,
        hand: [...current.hand, top],
        deck: rest,
        draws: [...current.draws, top],
      };
    });
  }

  function saveTestHand() {
    if (!sim || sim.phase !== "playing" || sim.saved || !sim.mulligan) return;
    const mulligan = sim.mulligan;
    const payload = {
      initialHand: sim.initialHand.map((copy) => copy.card.id),
      mulligan: {
        kept: mulligan.kept,
        returned: mulligan.returned.map((copy) => copy.card.id),
        drawn: mulligan.drawn.map((copy) => copy.card.id),
      },
      draws: sim.draws.map((copy) => copy.card.id),
    };
    setSaveError("");
    startSaving(async () => {
      const result = await saveTestHandAction(deckId, versionId, payload);
      if (result.error) {
        setSaveError(result.error);
      } else {
        setSim((current) => (current ? { ...current, saved: true } : current));
      }
    });
  }

  const status = inMulligan
    ? "Mulligan: seleziona le carte da cambiare oppure tieni la mano."
    : sim.mulligan?.kept
      ? "Mulligan concluso: mano tenuta senza cambiamenti."
      : `Mulligan concluso: ${sim.mulligan?.returned.length ?? 0} ${
          (sim.mulligan?.returned.length ?? 0) === 1 ? "carta cambiata" : "carte cambiate"
        }.`;

  return (
    <div className="vdl-th">
      <div className="vdl-th-bar">
        <div className="vdl-th-counter">
          <span>Mazzo</span>
          <strong className="vdl-mono">{sim.deck.length}</strong>
        </div>
        <div className="vdl-th-counter">
          <span>Mano</span>
          <strong className="vdl-mono">{sim.hand.length}</strong>
        </div>
        <p className="vdl-th-status" aria-live="polite">{status}</p>
        <button type="button" className="vdl-quiet-button" onClick={reset}>
          Reset
        </button>
      </div>

      <ul className="vdl-th-hand" aria-label="Carte in mano">
        {sim.hand.map((copy) => {
          const isSelected = selected.includes(copy.uid);
          const content = (
            <>
              <span className="vdl-th-image">
                {copy.card.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={copy.card.imageUrl}
                    alt={`Carta ${copy.card.name}`}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span aria-hidden="true">Immagine non disponibile</span>
                )}
              </span>
              {isSelected && <span className="vdl-th-badge">Da cambiare</span>}
              <span className="vdl-th-name">{copy.card.name}</span>
              <span className="vdl-th-code vdl-mono">{copy.card.cardNumber}</span>
            </>
          );
          return (
            <li key={copy.uid}>
              {inMulligan ? (
                <button
                  type="button"
                  className={`vdl-th-card${isSelected ? " is-selected" : ""}`}
                  aria-pressed={isSelected}
                  onClick={() => toggleSelected(copy.uid)}
                >
                  {content}
                </button>
              ) : (
                <div className="vdl-th-card">{content}</div>
              )}
            </li>
          );
        })}
      </ul>

      {inMulligan ? (
        <div className="vdl-th-actions">
          <button type="button" className="vdl-btn" onClick={confirmMulligan}>
            Conferma mulligan · {selected.length} {selected.length === 1 ? "carta" : "carte"}
          </button>
          <button type="button" className="vdl-quiet-button" onClick={keepHand}>
            Tieni la mano
          </button>
          <p className="vdl-th-note">
            Le carte selezionate vanno in fondo al mazzo, ne peschi altrettante e poi il mazzo viene mescolato.
          </p>
        </div>
      ) : (
        <div className="vdl-th-actions">
          <button type="button" className="vdl-btn" onClick={drawCard} disabled={!canDraw}>
            {sim.deck.length === 0
              ? "Mazzo esaurito"
              : sim.hand.length === HAND_SIZE
                ? "Pesca la sesta carta"
                : "Pesca una carta"}
          </button>
          <button
            type="button"
            className="vdl-quiet-button"
            onClick={saveTestHand}
            disabled={!canSave}
          >
            {saving ? "Salvataggio..." : "Salva Test Hand"}
          </button>
          {!sim.saved && (
            <p className="vdl-th-note">
              Salvando, questa versione non sarà più modificabile dal builder: per cambiarla dovrai crearne una nuova.
            </p>
          )}
        </div>
      )}

      {sim.saved && (
        <p className="vdl-feedback vdl-feedback-success">
          Test Hand salvato. Premi Reset per iniziare una nuova simulazione.
        </p>
      )}
      {saveError && <p className="vdl-feedback vdl-feedback-error">{saveError}</p>}
    </div>
  );
}