"use client";

import { useActionState, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  activateDeckVersionAction,
  compareDeckVersionsAction,
  createDeckVersionAction,
  searchDeckCards,
  saveDeckAction,
  toggleDeckFavoriteAction,
  type DeckActionState,
  type VersionComparisonState,
} from "./actions";
import {
  isGUnit,
  triggerKind,
  validateDeck,
  type DeckLine,
  type Restriction,
  type RideSlot,
  type RuleCard,
} from "@/lib/deck-rules";
import { computeDeckAnalytics } from "@/lib/deck-analytics";
import { MIN_MATCHES, formatRate, matrixTone, type MatchSummary } from "@/lib/matchup-stats";
import DeckAnalyticsView from "./deck-analytics-view";
import DeckSharePanel, { type DeckShareEntry } from "./deck-share-panel";
import type { Person } from "../friends/parts";

type Deck = {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  nation: string | null;
  archetype: string | null;
  cover_image_url: string | null;
  is_favorite: boolean;
  permission: "read" | "edit" | null;
};

type Version = {
  id: string;
  version_number: number;
  label: string | null;
  revision_notes: string | null;
  is_active: boolean;
  created_at: Date;
  created_by_id: string | null;
};

type StoredLine = {
  card: RuleCard;
  zone: "main" | "ride" | "g";
  rideSlot: RideSlot | null;
  quantity: number;
};

type Tab = "main" | "g" | "ride" | "analytics";

const INITIAL_STATE: DeckActionState = {};
const INITIAL_COMPARISON_STATE: VersionComparisonState = {};
const RIDE_SLOTS: { slot: RideSlot; label: string; hint: string }[] = [
  { slot: "grade0", label: "Grade 0", hint: "Unità di Grade 0" },
  { slot: "grade1", label: "Grade 1", hint: "Unità di Grade 1" },
  { slot: "grade2", label: "Grade 2", hint: "Unità di Grade 2" },
  { slot: "grade3", label: "Grade 3", hint: "Unità di Grade 3" },
  { slot: "crest", label: "Ride Deck Crest", hint: "Carta di tipo Ride Deck Crest" },
];

export default function DeckEditor({
  deck,
  versions,
  selectedVersion,
  cards,
  initialCards,
  restrictions,
  nations,
  editable,
  owner,
  locked,
  friends,
  shares,
}: {
  deck: Deck;
  versions: Version[];
  selectedVersion: Version | null;
  cards: StoredLine[];
  initialCards: RuleCard[];
  restrictions: Restriction[];
  nations: string[];
  editable: boolean;
  owner: boolean;
  locked: boolean;
  friends: Person[];
  shares: DeckShareEntry[];
}) {
  const router = useRouter();
  const [name, setName] = useState(deck.name);
  const [description, setDescription] = useState(deck.description ?? "");
  const [nation, setNation] = useState(deck.nation ?? "");
  const [archetype, setArchetype] = useState(deck.archetype ?? "");
  const [coverImageUrl, setCoverImageUrl] = useState(deck.cover_image_url ?? "");
  const [main, setMain] = useState<DeckLine[]>(() =>
    cards
      .filter((line) => line.zone === "main")
      .map(({ card, quantity }) => ({ card, quantity }))
  );
  const [gDeck, setGDeck] = useState<DeckLine[]>(() =>
    cards
      .filter((line) => line.zone === "g")
      .map(({ card, quantity }) => ({ card, quantity }))
  );
  const [ride, setRide] = useState<Partial<Record<RideSlot, RuleCard>>>(() =>
    Object.fromEntries(
      cards
        .filter((line) => line.zone === "ride" && line.rideSlot)
        .map((line) => [line.rideSlot!, line.card])
    )
  );
  const [search, setSearch] = useState("");
  const [gradeFilter, setGradeFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [triggerFilter, setTriggerFilter] = useState("");
  const effectiveTrigger = typeFilter === "Trigger Unit" ? triggerFilter : "";
  const [results, setResults] = useState(initialCards);
  const [searching, setSearching] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMoreCards, setHasMoreCards] = useState(initialCards.length === 48);
  const [targetRideSlot, setTargetRideSlot] = useState<RideSlot>("grade0");
  const [addTarget, setAddTarget] = useState<"main" | "ride" | "g">("main");
  const [activeTab, setActiveTab] = useState<Tab>("main");
  const [groupBy, setGroupBy] = useState<"grade" | "type" | "trigger" | "none">("grade");
  const [searchError, setSearchError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saveState, saveAction, saving] = useActionState(
    async (previousState: DeckActionState, formData: FormData) => {
      const result = await saveDeckAction(
        deck.id,
        selectedVersion?.id ?? "",
        previousState,
        formData
      );
      if (result.savedAt) setDirty(false);
      return result;
    },
    INITIAL_STATE
  );
  const [versionState, versionAction, creatingVersion] = useActionState(
    createDeckVersionAction.bind(null, deck.id, selectedVersion?.id ?? null),
    INITIAL_STATE
  );
  const searchRequest = useRef(0);
  const firstSearch = useRef(true);
  const catalogResultsRef = useRef<HTMLDivElement>(null);
  const catalogEndRef = useRef<HTMLDivElement>(null);
  const loadingMoreRef = useRef(false);
  const versionMenuRef = useRef<HTMLDetailsElement>(null);
  const detailsDialogRef = useRef<HTMLDialogElement>(null);

  const validation = useMemo(
    () => validateDeck({ nation: nation || null, main, gDeck, ride, restrictions }),
    [gDeck, main, nation, ride, restrictions]
  );

  const analytics = useMemo(
    () => computeDeckAnalytics({ main, ride }),
    [main, ride]
  );

  const mainById = useMemo(
    () => new Map(main.map((line) => [line.card.id, line.quantity])),
    [main]
  );
  const gById = useMemo(
    () => new Map(gDeck.map((line) => [line.card.id, line.quantity])),
    [gDeck]
  );
  const totalCopiesById = useMemo(() => {
    const copies = new Map(mainById);
    for (const [cardId, quantity] of gById) {
      copies.set(cardId, (copies.get(cardId) ?? 0) + quantity);
    }
    for (const card of Object.values(ride)) {
      if (card) copies.set(card.id, (copies.get(card.id) ?? 0) + 1);
    }
    return copies;
  }, [gById, mainById, ride]);

  useEffect(() => {
    if (versionState.versionId) {
      router.push(`/decks/${deck.id}?version=${versionState.versionId}`);
      router.refresh();
    }
  }, [deck.id, router, versionState.versionId]);

  useEffect(() => {
    if (saveState.versionId) {
      router.push(`/decks/${deck.id}?version=${saveState.versionId}`);
      router.refresh();
    }
  }, [deck.id, router, saveState.versionId]);

  useEffect(() => {
    if (firstSearch.current) {
      firstSearch.current = false;
      return;
    }
    const requestId = ++searchRequest.current;
    loadingMoreRef.current = false;
    setLoadingMore(false);
    setResults([]);
    setHasMoreCards(false);
    setSearching(true);
    setSearchError("");
    const timeout = window.setTimeout(() => {
      searchDeckCards(search, nation || null, gradeFilter, typeFilter, 0, effectiveTrigger)
        .then((cardsFound) => {
          if (requestId === searchRequest.current) {
            setResults(cardsFound);
            setHasMoreCards(cardsFound.length === 48);
            setSearchError("");
            setSearching(false);
          }
        })
        .catch((error: unknown) => {
          if (requestId === searchRequest.current) {
            setResults([]);
            setSearchError(
              error instanceof Error ? error.message : "Ricerca carte non riuscita."
            );
            setSearching(false);
          }
        });
    }, 220);
    return () => window.clearTimeout(timeout);
  }, [effectiveTrigger, gradeFilter, nation, search, typeFilter]);

  const loadMoreCards = useCallback(async () => {
    if (!hasMoreCards || searching || loadingMoreRef.current) return;
    const requestId = searchRequest.current;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setSearchError("");
    try {
      const nextCards = await searchDeckCards(
        search,
        nation || null,
        gradeFilter,
        typeFilter,
        results.length,
        effectiveTrigger
      );
      if (requestId === searchRequest.current) {
        setResults((current) => {
          const knownIds = new Set(current.map((card) => card.id));
          return [...current, ...nextCards.filter((card) => !knownIds.has(card.id))];
        });
        setHasMoreCards(nextCards.length === 48);
      }
    } catch (error: unknown) {
      if (requestId === searchRequest.current) {
        setSearchError(
          error instanceof Error ? error.message : "Caricamento delle carte non riuscito."
        );
      }
    } finally {
      if (requestId === searchRequest.current) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [effectiveTrigger, gradeFilter, hasMoreCards, nation, results.length, search, searching, typeFilter]);

  useEffect(() => {
    const sentinel = catalogEndRef.current;
    const container = catalogResultsRef.current;
    if (!sentinel || !container || !hasMoreCards || searching || searchError) return;

    const overflowY = window.getComputedStyle(container).overflowY;
    const root = overflowY === "auto" || overflowY === "scroll" ? container : null;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void loadMoreCards();
      },
      { root, rootMargin: "240px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreCards, loadMoreCards, searchError, searching]);

  // Il popover delle versioni si chiude con un clic fuori o con Esc.
  useEffect(() => {
    function closeVersionMenu(event: Event) {
      const menu = versionMenuRef.current;
      if (!menu || !menu.open) return;
      if (event.type === "keydown") {
        if ((event as KeyboardEvent).key === "Escape") menu.open = false;
        return;
      }
      if (!menu.contains(event.target as Node)) menu.open = false;
    }
    document.addEventListener("pointerdown", closeVersionMenu);
    document.addEventListener("keydown", closeVersionMenu);
    return () => {
      document.removeEventListener("pointerdown", closeVersionMenu);
      document.removeEventListener("keydown", closeVersionMenu);
    };
  }, []);

  function markDirty() {
    setDirty(true);
  }

  function addToMain(card: RuleCard) {
    setMain((current) => {
      const existing = current.find((line) => line.card.id === card.id);
      if (existing) {
        if (existing.quantity >= 50) return current;
        return current.map((line) =>
          line.card.id === card.id ? { ...line, quantity: line.quantity + 1 } : line
        );
      }
      return [...current, { card, quantity: 1 }];
    });
    markDirty();
  }

  function addToGDeck(card: RuleCard) {
    setGDeck((current) => {
      if (current.reduce((sum, line) => sum + line.quantity, 0) >= 16) return current;
      const currentCopies =
        (mainById.get(card.id) ?? 0) +
        (current.find((line) => line.card.id === card.id)?.quantity ?? 0) +
        (Object.values(ride).some((rideCard) => rideCard?.id === card.id) ? 1 : 0);
      if (currentCopies >= 4) return current;
      const existing = current.find((line) => line.card.id === card.id);
      return existing
        ? current.map((line) =>
            line.card.id === card.id
              ? { ...line, quantity: line.quantity + 1 }
              : line
          )
        : [...current, { card, quantity: 1 }];
    });
    markDirty();
  }

  function changeGQuantity(cardId: string, quantity: number) {
    setGDeck((current) => {
      if (quantity <= 0) return current.filter((line) => line.card.id !== cardId);
      return current.map((line) =>
        line.card.id === cardId
          ? { ...line, quantity: Math.min(4, quantity) }
          : line
      );
    });
    markDirty();
  }

  function changeQuantity(cardId: string, quantity: number) {
    setMain((current) => {
      if (quantity <= 0) return current.filter((line) => line.card.id !== cardId);
      return current.map((line) =>
        line.card.id === cardId ? { ...line, quantity: Math.min(50, quantity) } : line
      );
    });
    markDirty();
  }

  function assignRide(card: RuleCard) {
    setRide((current) => ({ ...current, [targetRideSlot]: card }));
    markDirty();
  }

  function selectRideSlot(slot: RideSlot) {
    setAddTarget("ride");
    setTriggerFilter("");
    setTargetRideSlot(slot);
    if (slot === "crest") {
      setGradeFilter("");
      setTypeFilter("Ride Deck Crest");
    } else {
      setGradeFilter(String(Number(slot.replace("grade", ""))));
      setTypeFilter("");
    }
  }

  function selectAddTarget(target: "main" | "g") {
    setAddTarget(target);
    setTriggerFilter("");
    setGradeFilter("");
    setTypeFilter(target === "g" ? "__g_unit__" : "");
  }

  // La tab attiva della composizione è anche la destinazione di aggiunta del catalogo.
  // La tab Analytics non cambia la destinazione: le statistiche seguono le aggiunte in tempo reale.
  function selectTab(tab: Tab) {
    setActiveTab(tab);
    if (tab === "analytics") return;
    if (!editable || isLocked) return;
    if (tab === "ride") selectRideSlot(targetRideSlot);
    else selectAddTarget(tab);
  }

  function removeRide(slot: RideSlot) {
    setRide((current) => {
      const next = { ...current };
      delete next[slot];
      return next;
    });
    markDirty();
  }

  const sortedMain = useMemo(
    () =>
      [...main].sort((a, b) => {
        const gradeA = Number(a.card.grade?.match(/\d+/)?.[0] ?? 99);
        const gradeB = Number(b.card.grade?.match(/\d+/)?.[0] ?? 99);
        return gradeA - gradeB || a.card.name.localeCompare(b.card.name);
      }),
    [main]
  );
  const sortedGDeck = useMemo(
    () =>
      [...gDeck].sort((a, b) => {
        const gradeA = Number(a.card.grade?.match(/\d+/)?.[0] ?? 99);
        const gradeB = Number(b.card.grade?.match(/\d+/)?.[0] ?? 99);
        return gradeA - gradeB || a.card.name.localeCompare(b.card.name);
      }),
    [gDeck]
  );

  const groups = useMemo(() => {
    if (groupBy === "none") return [["Lista completa", sortedMain]] as const;
    const grouped = new Map<string, DeckLine[]>();
    for (const line of sortedMain) {
      const key =
        groupBy === "grade"
          ? line.card.grade ?? "Grade non indicato"
          : groupBy === "type"
            ? line.card.type ?? "Tipo non indicato"
            : triggerKind(line.card)
              ? `${triggerKind(line.card)} Trigger`
              : line.card.type === "Trigger Order"
                ? "Trigger Order"
                : "Altre carte";
      grouped.set(key, [...(grouped.get(key) ?? []), line]);
    }
    return [...grouped.entries()];
  }, [groupBy, sortedMain]);

  const composition = JSON.stringify({
    main: main.map((line) => ({ cardId: line.card.id, quantity: line.quantity })),
    gDeck: gDeck.map((line) => ({ cardId: line.card.id, quantity: line.quantity })),
    ride: Object.entries(ride)
      .filter((entry): entry is [RideSlot, RuleCard] => Boolean(entry[1]))
      .map(([slot, card]) => ({ slot, cardId: card.id })),
  });
  const rideCount = Object.values(ride).filter(Boolean).length;
  const isLocked = locked || !editable;
  const canEdit = editable && !isLocked;
  const requiredRideGrade =
    addTarget === "ride" && targetRideSlot !== "crest"
      ? String(Number(targetRideSlot.replace("grade", "")))
      : "";
  const requiredType =
    addTarget === "g"
      ? "__g_unit__"
      : addTarget === "ride" && targetRideSlot === "crest"
        ? "Ride Deck Crest"
        : "";
  const activeFilterCount =
    Number(Boolean(gradeFilter) && gradeFilter !== requiredRideGrade) +
    Number(Boolean(typeFilter) && typeFilter !== requiredType) +
    Number(Boolean(effectiveTrigger));

  if (!selectedVersion) {
    return (
      <section className="vdl-version-empty">
        {/* A full navigation avoids restoring the editor's cached route state. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/decks" className="vdl-back">← I miei Deck</a>
        <h1>{deck.name}</h1>
        <p>Questo Deck non ha ancora una versione. Creane una per iniziare la composizione.</p>
        {editable ? <CreateFirstVersion deckId={deck.id} /> : <p>Chiedi al proprietario di creare la prima versione.</p>}
      </section>
    );
  }

  const targetText =
    addTarget === "main"
      ? "Main Deck"
      : addTarget === "g"
        ? "G Deck"
        : `Ride Deck · ${RIDE_SLOTS.find((slot) => slot.slot === targetRideSlot)?.label}`;
  const showNotices =
    locked || !editable || Boolean(saveState.error) || Boolean(saveState.success && !dirty);

  return (
    <div className="vdl-builder">
      <header className="vdl-bar">
        <div className="vdl-bar-row">
          <div className="vdl-bar-id">
            <div className="vdl-bar-title">
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/decks" className="vdl-back">← I miei Deck</a>
              <div className="vdl-bar-name">
                <h1 title={name}>{name}</h1>
                {owner && (
                  <form action={toggleDeckFavoriteAction.bind(null, deck.id)}>
                    <button
                      type="submit"
                      className="vdl-favorite-btn vdl-favorite-large"
                      aria-label={deck.is_favorite ? "Rimuovi dai preferiti" : "Aggiungi ai preferiti"}
                      title={deck.is_favorite ? "Rimuovi dai preferiti" : "Aggiungi ai preferiti"}
                    >
                      {deck.is_favorite ? "★" : "☆"}
                    </button>
                  </form>
                )}
              </div>
              <span className="vdl-bar-sub">
                {nation || "Nation da definire"}
                {archetype ? ` · ${archetype}` : ""}
              </span>
            </div>

            <details className="vdl-popover" ref={versionMenuRef}>
              <summary aria-label="Versioni del Deck">
                <span className="vdl-popover-label">Versione</span>
                <span className="vdl-mono">v{selectedVersion.version_number}</span>
                {selectedVersion.is_active && <span className="vdl-version-active">attiva</span>}
              </summary>
              <div className="vdl-popover-panel">
                <div className="vdl-pop-section">
                  <h3>Versioni</h3>
                  <div className="vdl-version-list" aria-label="Versioni del Deck">
                    {versions.map((version) => (
                      <Link
                        key={version.id}
                        href={`/decks/${deck.id}?version=${version.id}`}
                        className={`vdl-version-link${version.id === selectedVersion.id ? " is-current" : ""}`}
                        aria-current={version.id === selectedVersion.id ? "page" : undefined}
                      >
                        <span className="vdl-mono">v{version.version_number}</span>
                        <span className="vdl-version-text">
                          {version.label ?? `Versione ${version.version_number}`}
                          {version.revision_notes ? ` · ${version.revision_notes}` : ""}
                        </span>
                        {version.is_active && <span className="vdl-version-active">attiva</span>}
                      </Link>
                    ))}
                  </div>
                  {editable && !selectedVersion.is_active && (
                    <form
                      className="vdl-pop-action"
                      action={activateDeckVersionAction.bind(null, deck.id, selectedVersion.id)}
                    >
                      <button type="submit" className="vdl-quiet-button">
                        Imposta v{selectedVersion.version_number} come attiva
                      </button>
                    </form>
                  )}
                </div>

                {versions.length > 1 && (
                  <div className="vdl-pop-section">
                    <h3>Confronto</h3>
                    <VersionComparison
                      deckId={deck.id}
                      versions={versions}
                      selectedVersion={selectedVersion}
                    />
                  </div>
                )}

                {editable && (
                  <div className="vdl-pop-section">
                    <h3>Nuova versione</h3>
                    <p className="vdl-pop-text">
                      La nuova versione sarà una copia indipendente della composizione attuale.
                    </p>
                    <form action={versionAction} className="vdl-new-version-form">
                      <input type="hidden" name="composition" value={composition} />
                      <label className="vdl-field">
                        <span>Note di revisione</span>
                        <input className="vdl-input" name="revisionNotes" maxLength={2000} placeholder="Cosa vuoi provare o cambiare?" />
                      </label>
                      {versionState.error && <p className="vdl-feedback vdl-feedback-error">{versionState.error}</p>}
                      <button type="submit" className="vdl-quiet-button" disabled={creatingVersion}>
                        {creatingVersion ? "Creazione..." : "Crea nuova versione"}
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </details>
          </div>

          <div className="vdl-bar-actions">
            {owner && (
              <button
                type="button"
                className="vdl-quiet-button"
                onClick={() => detailsDialogRef.current?.showModal()}
              >
                Dettagli Deck
              </button>
            )}
            <div className={`vdl-validation-badge vdl-status-${validation.status}`}>
              <span className="vdl-validation-mark" aria-hidden="true" />
              {validation.status === "valid"
                ? "Deck valido"
                : validation.status === "warning"
                  ? "Da completare"
                  : "Errori da correggere"}
            </div>
            {canEdit && (
              <form action={saveAction} className="vdl-save-form">
                <input type="hidden" name="composition" value={composition} />
                <input type="hidden" name="name" value={name} />
                {owner && (
                  <>
                    <input type="hidden" name="description" value={description} />
                    <input type="hidden" name="nation" value={nation} />
                    <input type="hidden" name="archetype" value={archetype} />
                    <input type="hidden" name="coverImageUrl" value={coverImageUrl} />
                  </>
                )}
                <span className={dirty ? "vdl-unsaved" : "vdl-count"}>
                  {dirty ? "Modifiche non salvate" : "Modifiche salvate"}
                </span>
                <button type="submit" className="vdl-btn" disabled={saving || !dirty}>
                  {saving
                    ? "Salvataggio..."
                    : owner
                      ? "Salva Deck"
                      : "Salva come nuova versione"}
                </button>
              </form>
            )}
          </div>
        </div>

        <div className="vdl-stats">
          <Stat label="Main Deck" value={`${validation.stats.mainCount}/50`} />
          <Stat label="Ride Deck" value={`${rideCount}/5`} />
          <Stat label="G Deck" value={`${validation.stats.gCount}/16`} />
          <Stat label="Trigger" value={`${validation.stats.triggerTotal}/16`} />
          <span className="vdl-stat-triggers" aria-label="Dettaglio Trigger">
            <span>Critical <strong>{validation.stats.triggers.critical}</strong></span>
            <span>Draw <strong>{validation.stats.triggers.draw}</strong></span>
            <span>Front <strong>{validation.stats.triggers.front}</strong></span>
            <span>Heal <strong>{validation.stats.triggers.heal}</strong></span>
            <span>Over <strong>{validation.stats.triggers.over}</strong></span>
          </span>
        </div>
        <progress
          className={`vdl-main-progress vdl-progress-${validation.stats.mainCount < 50 ? "incomplete" : validation.stats.mainCount === 50 ? "complete" : "over"}`}
          value={Math.min(validation.stats.mainCount, 50)}
          max={50}
          aria-label={`${validation.stats.mainCount} carte su 50 nel Main Deck`}
        />
      </header>

      {showNotices && (
        <div className="vdl-notices">
          {locked && (
            <p className="vdl-lock-notice">
              Questa versione è in sola lettura per proteggere lo storico o la condivisione. Crea una nuova versione per continuare.
            </p>
          )}
          {!editable && (
            <p className="vdl-lock-notice">Hai accesso in sola lettura a questo Deck condiviso.</p>
          )}
          {saveState.error && <p className="vdl-feedback vdl-feedback-error">{saveState.error}</p>}
          {saveState.success && !dirty && (
            <p className="vdl-feedback vdl-feedback-success">{saveState.success}</p>
          )}
        </div>
      )}

      <div className={`vdl-builder-layout${canEdit ? "" : " is-readonly"}`}>
        {canEdit && (
          <section className="vdl-card-search" aria-labelledby="builder-card-search">
            <header className="vdl-catalog-bar">
              <h2 id="builder-card-search">Catalogo carte</h2>
              <label className="vdl-sr-only" htmlFor="builder-search">Cerca per nome o codice</label>
              <input
                id="builder-search"
                className="vdl-input vdl-catalog-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cerca per nome o codice"
              />
              <label className="vdl-sr-only" htmlFor="builder-grade">Grade</label>
              <select id="builder-grade" className="vdl-input vdl-catalog-select" value={gradeFilter} onChange={(event) => setGradeFilter(event.target.value)}>
                <option value="">Grade: tutti</option>
                {[0, 1, 2, 3, 4].map((grade) => <option key={grade} value={String(grade)}>Grade {grade}</option>)}
              </select>
              <label className="vdl-sr-only" htmlFor="builder-type">Tipo carta</label>
              <select id="builder-type" className="vdl-input vdl-catalog-select" value={typeFilter} onChange={(event) => { setTypeFilter(event.target.value); if (event.target.value !== "Trigger Unit") setTriggerFilter(""); }}>
                <option value="">Tipo: tutti</option>
                <option value="Normal Unit">Normal Unit</option>
                <option value="Trigger Unit">Trigger Unit</option>
                <option value="__g_unit__">G Unit</option>
                {["Normal Order", "Blitz Order", "Set Order", "Trigger Order", "Ride Deck Crest"].map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
              {typeFilter === "Trigger Unit" && (
                <>
                  <label className="vdl-sr-only" htmlFor="builder-trigger">Tipo di trigger</label>
                  <select id="builder-trigger" className="vdl-input vdl-catalog-select" value={triggerFilter} onChange={(event) => setTriggerFilter(event.target.value)}>
                    <option value="">Trigger: tutti</option>
                    {[
                      ["critical", "Critical"],
                      ["draw", "Draw"],
                      ["front", "Front"],
                      ["heal", "Heal"],
                      ["over", "Over"],
                    ].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </>
              )}
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  className="vdl-filter-reset"
                  onClick={() => {
                    if (addTarget === "ride") {
                      selectRideSlot(targetRideSlot);
                    } else {
                      selectAddTarget(addTarget);
                    }
                  }}
                >
                  Azzera filtri
                </button>
              )}
            </header>
            <div className="vdl-catalog-status">
              <span>
                Aggiunta a <strong>{targetText}</strong>
                {" · "}
                {nation
                  ? `Filtrate per ${nation}`
                  : "Seleziona una Nation nei dettagli del Deck per filtrare le carte."}
              </span>
              <span className="vdl-count" aria-live="polite">
                {searching
                  ? "Ricerca..."
                  : hasMoreCards
                    ? `${results.length}+ carte caricate`
                    : `${results.length} carte trovate`}
              </span>
            </div>
            <div className="vdl-catalog-results" ref={catalogResultsRef}>
              {searchError && (
                <p className="vdl-feedback vdl-feedback-error">
                  {searchError}
                  {results.length > 0 && (
                    <button
                      type="button"
                      className="vdl-filter-reset"
                      onClick={() => {
                        setSearchError("");
                        void loadMoreCards();
                      }}
                    >
                      Riprova
                    </button>
                  )}
                </p>
              )}
              <div
                className="vdl-search-results"
                aria-live="polite"
                aria-busy={searching || loadingMore}
              >
                {searching ? (
                  <p className="vdl-search-prompt">Ricerca carte in corso...</p>
                ) : results.length === 0 && searchError ? (
                  <p className="vdl-empty">Correggi l&apos;errore mostrato sopra e riprova.</p>
                ) : results.length === 0 ? (
                  <p className="vdl-empty">Nessuna carta trovata. Prova a cambiare i filtri o la ricerca.</p>
                ) : results.map((card) => {
                  const rideAlreadyAssigned = ride[targetRideSlot]?.id === card.id;
                  const rideUsedElsewhere = Object.entries(ride).some(
                    ([slot, assigned]) => slot !== targetRideSlot && assigned?.id === card.id
                  );
                  const rideSlotLabel = RIDE_SLOTS.find((slot) => slot.slot === targetRideSlot)?.label;
                  const slotGrade = targetRideSlot === "crest"
                    ? null
                    : Number(targetRideSlot.replace("grade", ""));
                  const cardGrade = Number(card.grade?.match(/\d+/)?.[0] ?? Number.NaN);
                  const rideCompatible = targetRideSlot === "crest"
                    ? card.type === "Ride Deck Crest"
                    : ["Normal Unit", "Trigger Unit"].includes(card.type ?? "") &&
                      cardGrade === slotGrade;
                  const mainCopies = mainById.get(card.id) ?? 0;
                  const gCopies = gById.get(card.id) ?? 0;
                  const totalCopies = totalCopiesById.get(card.id) ?? 0;
                  const mainLimitReached = validation.stats.mainCount >= 50 || mainCopies >= 50;
                  const gLimitReached =
                    validation.stats.gCount >= 16 || totalCopies >= 4;
                  const gLimitLabel = validation.stats.gCount >= 16
                    ? "G Deck completo"
                    : "Limite di 4 copie raggiunto";
                  const addDisabled =
                    addTarget === "main"
                      ? mainLimitReached
                      : addTarget === "g"
                        ? !isGUnit(card) || gLimitReached
                        : rideAlreadyAssigned || rideUsedElsewhere || !rideCompatible;
                  const addLabel =
                    addTarget === "main"
                      ? `${mainLimitReached ? "Limite raggiunto per" : "Aggiungi"} ${card.name} al Main Deck`
                      : addTarget === "g"
                        ? `${!isGUnit(card) ? "Non è una G Unit:" : gLimitReached ? `${gLimitLabel}:` : "Aggiungi"} ${card.name} al G Deck`
                        : `${rideAlreadyAssigned || rideUsedElsewhere ? "Già assegnata nel Ride Deck:" : rideCompatible ? "Assegna" : "Non compatibile con"} ${card.name} ${rideSlotLabel}`;
                  return (
                    <article
                      key={card.id}
                      className={`vdl-search-card${addDisabled ? " is-unavailable" : ""}`}
                    >
                      <div className="vdl-search-image">
                        {card.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={card.imageUrl} alt={`Carta ${card.name}`} loading="lazy" referrerPolicy="no-referrer" />
                        ) : <span className="vdl-search-noimage" aria-hidden="true">Immagine non disponibile</span>}
                        {(mainCopies > 0 || gCopies > 0) && (
                          <span className="vdl-card-in-deck vdl-mono">
                            {mainCopies > 0 ? `Main ${mainCopies}` : ""}
                            {mainCopies > 0 && gCopies > 0 ? " · " : ""}
                            {gCopies > 0 ? `G ${gCopies}` : ""}
                          </span>
                        )}
                        <button
                          type="button"
                          className={`vdl-card-add${addTarget === "ride" ? " is-ride" : ""}`}
                          onClick={() => {
                            if (addTarget === "main") addToMain(card);
                            else if (addTarget === "g") addToGDeck(card);
                            else assignRide(card);
                          }}
                          disabled={addDisabled}
                          aria-label={addLabel}
                          title={addLabel}
                        >
                          {addTarget === "ride" ? "Assegna" : "+"}
                        </button>
                      </div>
                      <div className="vdl-search-card-info">
                        <strong title={card.name}>{card.name}</strong>
                        <span className="vdl-mono">{card.cardNumber}</span>
                        <span>
                          {[
                            card.grade
                              ? /^\d+$/.test(card.grade)
                                ? `Grade ${card.grade}`
                                : card.grade
                              : null,
                            card.type,
                          ].filter(Boolean).join(" · ")}
                        </span>
                      </div>
                    </article>
                  );
                })}
                {hasMoreCards && results.length > 0 && (
                  <div className="vdl-catalog-end" ref={catalogEndRef}>
                    {loadingMore && <span className="vdl-search-prompt">Caricamento altre carte...</span>}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        <section className="vdl-deck-composition" aria-label="Composizione del Deck">
          <div className="vdl-tabs" role="tablist" aria-label="Zone del Deck">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "main"}
              className={activeTab === "main" ? "is-selected" : ""}
              onClick={() => selectTab("main")}
            >
              Main Deck <span className="vdl-mono">{validation.stats.mainCount}/50</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "g"}
              className={activeTab === "g" ? "is-selected" : ""}
              onClick={() => selectTab("g")}
            >
              G Deck <span className="vdl-mono">{validation.stats.gCount}/16</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "ride"}
              className={activeTab === "ride" ? "is-selected" : ""}
              onClick={() => selectTab("ride")}
            >
              Ride Deck <span className="vdl-mono">{rideCount}/5</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "analytics"}
              className={activeTab === "analytics" ? "is-selected" : ""}
              onClick={() => selectTab("analytics")}
            >
              Analytics
            </button>
          </div>

          {(activeTab === "main" || activeTab === "g") && (
            <div className="vdl-comp-tools">
              {activeTab === "main" ? (
                <label className="vdl-list-select">
                  <span>Mostra per</span>
                  <select className="vdl-input" aria-label="Raggruppa Main Deck" value={groupBy} onChange={(event) => setGroupBy(event.target.value as typeof groupBy)}>
                    <option value="grade">Grade</option>
                    <option value="type">Tipo</option>
                    <option value="trigger">Trigger</option>
                    <option value="none">Nessun gruppo</option>
                  </select>
                </label>
              ) : (
                <span className="vdl-count">Solo G Unit · massimo 16 carte</span>
              )}
            </div>
          )}

          <div className="vdl-comp-body" role="tabpanel">
            {activeTab === "main" &&
              (main.length === 0 ? (
                <p className="vdl-empty vdl-main-empty">Aggiungi carte dal database per iniziare a costruire il Main Deck.</p>
              ) : (
                groups.map(([group, lines]) => (
                  <section key={group} className="vdl-card-group">
                    {groupBy !== "none" && (
                      <h3>
                        <span>{group}</span>
                        <span className="vdl-mono">
                          {lines.reduce((sum, line) => sum + line.quantity, 0)}
                        </span>
                      </h3>
                    )}
                    <LineList
                      lines={lines}
                      editable={canEdit}
                      zone="main"
                      onChange={changeQuantity}
                      increaseDisabled={() => false}
                    />
                  </section>
                ))
              ))}

            {activeTab === "g" &&
              (sortedGDeck.length === 0 ? (
                <p className="vdl-empty vdl-main-empty">
                  Il G Deck è vuoto. Seleziona la tab “G Deck” e aggiungi fino a 16 carte G Unit dal catalogo.
                </p>
              ) : (
                <LineList
                  lines={sortedGDeck}
                  editable={canEdit}
                  zone="g"
                  onChange={changeGQuantity}
                  increaseDisabled={(cardId) =>
                    validation.stats.gCount >= 16 || (totalCopiesById.get(cardId) ?? 0) >= 4
                  }
                />
              ))}

            {activeTab === "ride" && (
              <>
                <p className="vdl-count vdl-ride-note">Cinque slot · separato dal Main Deck</p>
                <div className="vdl-ride-slots">
                  {RIDE_SLOTS.map(({ slot, label, hint }) => {
                    const card = ride[slot];
                    const isTarget = targetRideSlot === slot && addTarget === "ride";
                    return (
                      <div className={`vdl-ride-slot${card ? " is-filled" : ""}${isTarget ? " is-target" : ""}`} key={slot}>
                        <button
                          type="button"
                          className="vdl-ride-slot-main"
                          aria-pressed={isTarget}
                          onClick={() => selectRideSlot(slot)}
                          disabled={!canEdit}
                        >
                          <strong>{label}</strong>
                          <span className="vdl-ride-slot-image">
                            {card?.imageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={card.imageUrl} alt={`Carta ${card.name}`} loading="lazy" referrerPolicy="no-referrer" />
                            ) : (
                              <span aria-hidden="true">{card ? "Immagine non disponibile" : "Slot vuoto"}</span>
                            )}
                          </span>
                          {card ? (
                            <span className="vdl-ride-slot-name">
                              <span>{card.name}</span>
                              <small className="vdl-mono">{card.cardNumber}</small>
                            </span>
                          ) : (
                            <span className="vdl-ride-slot-hint">{hint}</span>
                          )}
                        </button>
                        {card && canEdit && (
                          <button type="button" className="vdl-remove-btn" onClick={() => removeRide(slot)}>Rimuovi</button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {activeTab === "analytics" && <DeckAnalyticsView analytics={analytics} />}
          </div>

          <ValidationPanel checks={validation.checks} status={validation.status} />
        </section>
      </div>

      {owner && (
        <dialog
          ref={detailsDialogRef}
          className="vdl-drawer"
          aria-labelledby="builder-details-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) event.currentTarget.close();
          }}
        >
          <div className="vdl-drawer-head">
            <h2 id="builder-details-title">Dettagli Deck</h2>
            <button type="button" className="vdl-quiet-button" onClick={() => detailsDialogRef.current?.close()}>
              Chiudi
            </button>
          </div>
          <div className="vdl-drawer-body">
            <div className="vdl-field">
              <label htmlFor="builder-name">Nome Deck</label>
              <input id="builder-name" className="vdl-input" name="name" value={name} maxLength={100} onChange={(event) => { setName(event.target.value); markDirty(); }} disabled={isLocked} />
            </div>
            <div className="vdl-field">
              <label htmlFor="builder-nation">Nation</label>
              <select id="builder-nation" className="vdl-input" value={nation} onChange={(event) => { setNation(event.target.value); markDirty(); }} disabled={isLocked}>
                <option value="">Da definire</option>
                {nations.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </div>
            <div className="vdl-field">
              <label htmlFor="builder-archetype">Vanguard / archetipo</label>
              <input id="builder-archetype" className="vdl-input" value={archetype} maxLength={120} onChange={(event) => { setArchetype(event.target.value); markDirty(); }} disabled={isLocked} />
            </div>
            <div className="vdl-field">
              <label htmlFor="builder-cover">URL immagine di copertina</label>
              <input id="builder-cover" className="vdl-input" type="url" value={coverImageUrl} maxLength={2048} onChange={(event) => { setCoverImageUrl(event.target.value); markDirty(); }} disabled={isLocked} placeholder="https://…" />
            </div>
            {coverImageUrl && (
              <div className="vdl-deck-cover">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={coverImageUrl} alt={`Copertina del Deck ${name}`} referrerPolicy="no-referrer" />
              </div>
            )}
            <div className="vdl-field vdl-deck-description">
              <label htmlFor="builder-description">Descrizione</label>
              <textarea id="builder-description" className="vdl-input vdl-textarea" value={description} maxLength={2000} rows={4} onChange={(event) => { setDescription(event.target.value); markDirty(); }} disabled={isLocked} />
            </div>
            <p className="vdl-count">Le modifiche ai dettagli vengono salvate con “Salva Deck”.</p>
            <DeckSharePanel deckId={deck.id} friends={friends} shares={shares} />
          </div>
        </dialog>
      )}
    </div>
  );
}

export function CreateFirstVersion({ deckId }: { deckId: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(
    createDeckVersionAction.bind(null, deckId, null),
    INITIAL_STATE
  );
  useEffect(() => {
    if (state.versionId) {
      router.push(`/decks/${deckId}?version=${state.versionId}`);
      router.refresh();
    }
  }, [deckId, router, state.versionId]);

  return (
    <form action={action} className="vdl-new-version-form">
      <label className="vdl-field">
        <span>Note iniziali</span>
        <input className="vdl-input" name="revisionNotes" maxLength={2000} placeholder="Opzionale" />
      </label>
      {state.error && <p className="vdl-feedback vdl-feedback-error">{state.error}</p>}
      <button type="submit" className="vdl-btn" disabled={pending}>
        {pending ? "Creazione..." : "Crea prima versione"}
      </button>
    </form>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="vdl-stat">
      <span>{label}</span>
      <strong className="vdl-mono">{value}</strong>
    </div>
  );
}

function QuantityControl({
  name,
  quantity,
  zone,
  onChange,
  increaseDisabled,
}: {
  name: string;
  quantity: number;
  zone: "main" | "g";
  onChange: (quantity: number) => void;
  increaseDisabled: boolean;
}) {
  return (
    <div className="vdl-quantity-control">
      <button
        type="button"
        aria-label={`Rimuovi una copia di ${name}${zone === "g" ? " dal G Deck" : ""}`}
        onClick={() => onChange(quantity - 1)}
      >
        −
      </button>
      <span className="vdl-mono">{quantity}</span>
      <button
        type="button"
        aria-label={`Aggiungi una copia di ${name}${zone === "g" ? " al G Deck" : ""}`}
        onClick={() => onChange(quantity + 1)}
        disabled={increaseDisabled}
      >
        +
      </button>
    </div>
  );
}

function LineList({
  lines,
  editable,
  zone,
  onChange,
  increaseDisabled,
}: {
  lines: readonly DeckLine[];
  editable: boolean;
  zone: "main" | "g";
  onChange: (cardId: string, quantity: number) => void;
  increaseDisabled: (cardId: string) => boolean;
}) {
  return (
    <div className="vdl-line-grid">
      {lines.map(({ card, quantity }) => (
        <div className="vdl-line-tile" key={card.id}>
          <div className="vdl-line-image">
            {card.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={card.imageUrl} alt={`Carta ${card.name}`} loading="lazy" referrerPolicy="no-referrer" />
            ) : <span aria-hidden="true">Immagine non disponibile</span>}
            <span className="vdl-line-qty vdl-mono">×{quantity}</span>
          </div>
          <div className="vdl-line-info">
            <strong title={card.name}>{card.name}</strong>
            <span className="vdl-mono">{card.cardNumber}</span>
          </div>
          {editable && (
            <QuantityControl
              name={card.name}
              quantity={quantity}
              zone={zone}
              onChange={(next) => onChange(card.id, next)}
              increaseDisabled={increaseDisabled(card.id)}
            />
          )}
        </div>
      ))}
    </div>
  );
}

function ValidationPanel({
  checks,
  status,
}: {
  checks: ReturnType<typeof validateDeck>["checks"];
  status: ReturnType<typeof validateDeck>["status"];
}) {
  const problems = checks.filter((check) => check.status !== "ok");
  const summary =
    status === "valid"
      ? "Tutti i controlli sono superati"
      : status === "warning"
        ? `${problems.length} aspetti da completare`
        : `${problems.length} problemi da correggere`;
  if (problems.length === 0) {
    return (
      <div className={`vdl-validation-panel vdl-validation-${status}`}>
        <div className="vdl-validation-static">
          <strong>Verifica regole</strong>
          <span>{summary}</span>
        </div>
      </div>
    );
  }
  return (
    <details className={`vdl-validation-panel vdl-validation-${status}`}>
      <summary>
        <strong>Verifica regole</strong>
        <span>{summary}</span>
      </summary>
      <ul className="vdl-check-list">
        {problems.map((check) => (
          <li key={check.id} className={`vdl-check vdl-check-${check.status}`}>
            <span className="vdl-check-indicator" aria-hidden="true" />
            <span className="vdl-check-label">{check.label}</span>
            <span>{check.message}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function VersionComparison({
  deckId,
  versions,
  selectedVersion,
}: {
  deckId: string;
  versions: Version[];
  selectedVersion: Version;
}) {
  const otherVersion = versions.find((version) => version.id !== selectedVersion.id);
  const [state, action, pending] = useActionState(
    compareDeckVersionsAction.bind(null, deckId),
    INITIAL_COMPARISON_STATE
  );
  const comparison = state.comparison;
  const grades = comparison
    ? [...new Set([...Object.keys(comparison.totals.gradeFrom), ...Object.keys(comparison.totals.gradeTo)])]
        .sort((a, b) => Number(a.match(/\d+/)?.[0] ?? 99) - Number(b.match(/\d+/)?.[0] ?? 99))
    : [];
  const triggers = comparison
    ? [...new Set([...Object.keys(comparison.totals.triggersFrom), ...Object.keys(comparison.totals.triggersTo)])]
    : [];

  return (
    <div className="vdl-version-compare">
      <form action={action} className="vdl-version-compare-form">
        <label>
          <span>Da</span>
          <select className="vdl-input" name="fromVersionId" defaultValue={selectedVersion.id}>
            {versions.map((version) => (
              <option key={version.id} value={version.id}>v{version.version_number}</option>
            ))}
          </select>
        </label>
        <label>
          <span>A</span>
          <select className="vdl-input" name="toVersionId" defaultValue={otherVersion?.id}>
            {versions.map((version) => (
              <option key={version.id} value={version.id}>v{version.version_number}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="vdl-quiet-button" disabled={pending}>
          {pending ? "Confronto..." : "Confronta"}
        </button>
      </form>
      {state.error && <p className="vdl-feedback vdl-feedback-error">{state.error}</p>}
      {comparison && (
        <div className="vdl-comparison-result">
          <div className="vdl-comparison-stats">
            <span>Main Deck <strong>{comparison.totals.mainFrom} → {comparison.totals.mainTo}</strong></span>
            <span>Ride Deck <strong>{comparison.totals.rideFrom} → {comparison.totals.rideTo}</strong></span>
            <span>G Deck <strong>{comparison.totals.gFrom} → {comparison.totals.gTo}</strong></span>
            {grades.map((grade) => (
              <span key={grade}>
                {grade} <strong>
                  {comparison.totals.gradeFrom[grade] ?? 0} → {comparison.totals.gradeTo[grade] ?? 0}
                </strong>
              </span>
            ))}
            {triggers.map((trigger) => (
              <span key={trigger}>
                {trigger} <strong>
                  {comparison.totals.triggersFrom[trigger] ?? 0} → {comparison.totals.triggersTo[trigger] ?? 0}
                </strong>
              </span>
            ))}
          </div>
          {comparison.changes.length ? (
            <ul className="vdl-comparison-changes">
              {comparison.changes.map((change) => (
                <li key={change.key}>
                  <span className="vdl-comparison-zone">
                    {change.zone === "ride"
                      ? `Ride Deck · ${change.rideSlot}`
                      : change.zone === "g"
                        ? "G Deck"
                        : "Main Deck"}
                  </span>
                  <span>
                    {change.zone === "ride"
                      ? `${change.fromName ?? "Slot vuoto"} → ${change.toName ?? "Slot vuoto"}`
                      : change.fromName ?? change.toName}
                  </span>
                  {change.zone !== "ride" && (
                    <span className="vdl-mono">{change.fromQuantity} → {change.toQuantity}</span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="vdl-count">Le due versioni hanno la stessa composizione.</p>
          )}
          <PerformanceComparison
            performance={comparison.performance}
            fromVersion={comparison.fromVersion}
            toVersion={comparison.toVersion}
          />
        </div>
      )}
    </div>
  );
}

type PerformanceData = NonNullable<VersionComparisonState["comparison"]>["performance"];

type SummaryRow = {
  key: string;
  label: string;
  always?: boolean;
  value: (summary: MatchSummary) => string;
  rate?: (summary: MatchSummary) => number | null;
  colored?: boolean;
};

function rateWithCount(rate: number | null, wins: number, total: number) {
  return `${formatRate(rate)} (${wins}/${total})`;
}

const SUMMARY_ROWS: SummaryRow[] = [
  { key: "total", label: "Match", always: true, value: (s) => String(s.total) },
  { key: "record", label: "Vittorie / Sconfitte", value: (s) => `${s.wins} / ${s.losses}` },
  {
    key: "win",
    label: "Win rate match",
    value: (s) => rateWithCount(s.winRate, s.wins, s.total),
    rate: (s) => s.winRate,
    colored: true,
  },
  { key: "dice-record", label: "Dadi vinti / persi", value: (s) => `${s.diceWins} / ${s.diceLosses}` },
  {
    key: "dice",
    label: "Win rate dadi",
    value: (s) => rateWithCount(s.diceWinRate, s.diceWins, s.total),
    rate: (s) => s.diceWinRate,
  },
  {
    key: "first",
    label: "Win rate da primo",
    value: (s) => rateWithCount(s.first.winRate, s.first.wins, s.first.total),
    rate: (s) => s.first.winRate,
    colored: true,
  },
  {
    key: "second",
    label: "Win rate da secondo",
    value: (s) => rateWithCount(s.second.winRate, s.second.wins, s.second.total),
    rate: (s) => s.second.winRate,
    colored: true,
  },
];

// Differenza in punti percentuali (versione "A" meno versione "Da").
function rateDelta(from: number | null, to: number | null) {
  if (from === null || to === null) return null;
  const diff = Math.round((to - from) * 10) / 10;
  const text = `${diff > 0 ? "+" : diff < 0 ? "−" : ""}${Math.abs(diff).toFixed(1).replace(".", ",")} pt`;
  return { text, sign: diff > 0 ? 1 : diff < 0 ? -1 : 0 };
}

function DeltaCell({
  from,
  to,
  enabled,
  colored,
}: {
  from: number | null;
  to: number | null;
  enabled: boolean;
  colored: boolean;
}) {
  const delta = enabled ? rateDelta(from, to) : null;
  if (!delta) return <td className="vdl-vc-delta vdl-vc-none">—</td>;
  const tone = colored ? (delta.sign > 0 ? " is-up" : delta.sign < 0 ? " is-down" : "") : "";
  return <td className={`vdl-vc-delta vdl-mono${tone}`}>{delta.text}</td>;
}

function MatchupCell({ summary }: { summary: MatchSummary }) {
  if (summary.total === 0) return <span className="vdl-vc-none">Nessun match</span>;
  if (summary.total < MIN_MATCHES) {
    return (
      <span className="vdl-vc-tone vdl-vc-insufficient">
        Dati insufficienti · {summary.total} match
      </span>
    );
  }
  return (
    <span className={`vdl-vc-tone vdl-vc-${matrixTone(summary)}`}>
      <strong className="vdl-mono">{formatRate(summary.winRate)}</strong> · {summary.total} match
    </span>
  );
}

function PerformanceComparison({
  performance,
  fromVersion,
  toVersion,
}: {
  performance: PerformanceData;
  fromVersion: number;
  toVersion: number;
}) {
  if (performance.restricted) {
    return (
      <section className="vdl-vc-section">
        <h4 className="vdl-vc-title">Performance dei match</h4>
        <p className="vdl-count">
          Le statistiche delle performance sono disponibili esclusivamente al proprietario del deck.
        </p>
      </section>
    );
  }

  const { from, to, matchups } = performance;
  if (from.total === 0 && to.total === 0) {
    return (
      <section className="vdl-vc-section">
        <h4 className="vdl-vc-title">Performance dei match</h4>
        <p className="vdl-count">Nessun match registrato per queste due versioni.</p>
      </section>
    );
  }

  const fromOk = from.total >= MIN_MATCHES;
  const toOk = to.total >= MIN_MATCHES;

  return (
    <section className="vdl-vc-section">
      <h4 className="vdl-vc-title">Performance dei match</h4>
      <div className="vdl-vc-scroll">
        <table className="vdl-vc-table">
          <thead>
            <tr>
              <th scope="col">Metrica</th>
              <th scope="col">
                v{fromVersion}
                {!fromOk && <span className="vdl-vc-badge">Dati insufficienti</span>}
              </th>
              <th scope="col">
                v{toVersion}
                {!toOk && <span className="vdl-vc-badge">Dati insufficienti</span>}
              </th>
              <th scope="col">Differenza</th>
            </tr>
          </thead>
          <tbody>
            {SUMMARY_ROWS.map((row) => (
              <tr key={row.key}>
                <th scope="row">{row.label}</th>
                <td className="vdl-mono">{row.always || fromOk ? row.value(from) : "—"}</td>
                <td className="vdl-mono">{row.always || toOk ? row.value(to) : "—"}</td>
                {row.rate ? (
                  <DeltaCell
                    from={row.rate(from)}
                    to={row.rate(to)}
                    enabled={fromOk && toOk}
                    colored={Boolean(row.colored)}
                  />
                ) : (
                  <td className="vdl-vc-delta vdl-vc-none">—</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h4 className="vdl-vc-title">Per archetipo avversario</h4>
      <div className="vdl-vc-scroll">
        <table className="vdl-vc-table">
          <thead>
            <tr>
              <th scope="col">Archetipo</th>
              <th scope="col">v{fromVersion}</th>
              <th scope="col">v{toVersion}</th>
              <th scope="col">Differenza</th>
            </tr>
          </thead>
          <tbody>
            {matchups.map((matchup) => (
              <tr key={matchup.matchupId}>
                <th scope="row">{matchup.name}</th>
                <td><MatchupCell summary={matchup.from} /></td>
                <td><MatchupCell summary={matchup.to} /></td>
                <DeltaCell
                  from={matchup.from.winRate}
                  to={matchup.to.winRate}
                  enabled={matchup.from.total >= MIN_MATCHES && matchup.to.total >= MIN_MATCHES}
                  colored
                />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="vdl-count vdl-vc-note">
        Soglia minima: {MIN_MATCHES} match per ciascuna versione. Ogni versione usa solo i propri match,
        mai aggregati con quelli di altre versioni. Il win rate dei dadi è separato dal win rate dei match.
      </p>
    </section>
  );
}