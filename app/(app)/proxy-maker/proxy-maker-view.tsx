"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { RuleCard } from "@/lib/deck-rules";
import {
    CARDS_PER_PAGE_MANUAL_MAX,
    CARDS_PER_PAGE_MANUAL_MIN,
    CUSTOM_TEXT_MAX_LENGTH,
    DEFAULT_PROXY_SETTINGS,
    MARGIN_MM_MAX,
    MARGIN_MM_MIN,
    SPACING_MM_MAX,
    SPACING_MM_MIN,
    clampProxySettings,
    type ProxySettings,
} from "@/lib/proxy-layout";
import {
    importDeckVersionForProxy,
    listDeckVersionsForProxy,
    searchProxyCards,
    type ProxyDeckVersionOption,
} from "./actions";
import ProxyPreview from "./proxy-preview";
import { PROXY_MAX_TOTAL_COPIES, totalCopies, type ProxyDeckOption, type ProxyLine } from "./types";

type Tab = "selection" | "customize" | "preview";

export default function ProxyMakerView({
    isLoggedIn,
    decks,
}: {
    isLoggedIn: boolean;
    decks: ProxyDeckOption[];
}) {
    const [lines, setLines] = useState<ProxyLine[]>([]);
    const [activeTab, setActiveTab] = useState<Tab>("selection");

    // --- Personalizzazione: impostazioni del foglio di stampa ---
    const [settings, setSettings] = useState<ProxySettings>(DEFAULT_PROXY_SETTINGS);
    const updateSettings = useCallback((partial: Partial<ProxySettings>) => {
        setSettings((current) => clampProxySettings({ ...current, ...partial }));
    }, []);

    // --- Ricerca carte: stesso schema del Deck Builder (debounce + scroll infinito),
    // ma senza nessun vincolo di Nation (qui non esiste un Deck "in costruzione"). ---
    const [search, setSearch] = useState("");
    const [gradeFilter, setGradeFilter] = useState("");
    const [typeFilter, setTypeFilter] = useState("");
    const [triggerFilter, setTriggerFilter] = useState("");
    const effectiveTrigger = typeFilter === "Trigger Unit" ? triggerFilter : "";
    const [results, setResults] = useState<RuleCard[]>([]);
    const [searching, setSearching] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMoreCards, setHasMoreCards] = useState(false);
    const [searchError, setSearchError] = useState("");

    const searchRequest = useRef(0);
    const catalogResultsRef = useRef<HTMLDivElement>(null);
    const catalogEndRef = useRef<HTMLDivElement>(null);
    const loadingMoreRef = useRef(false);

    useEffect(() => {
        const requestId = ++searchRequest.current;
        loadingMoreRef.current = false;
        setLoadingMore(false);
        setResults([]);
        setHasMoreCards(false);
        setSearching(true);
        setSearchError("");
        const timeout = window.setTimeout(() => {
            searchProxyCards(search, null, gradeFilter, typeFilter, 0, effectiveTrigger)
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
    }, [effectiveTrigger, gradeFilter, search, typeFilter]);

    const loadMoreCards = useCallback(async () => {
        if (!hasMoreCards || searching || loadingMoreRef.current) return;
        const requestId = searchRequest.current;
        loadingMoreRef.current = true;
        setLoadingMore(true);
        setSearchError("");
        try {
            const nextCards = await searchProxyCards(
                search,
                null,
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
    }, [effectiveTrigger, gradeFilter, hasMoreCards, results.length, search, searching, typeFilter]);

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

    // --- Selezione: aggiunta/rimozione/quantita', con il limite di 300 copie totali ---
    const linesByCardId = useMemo(
        () => new Map(lines.map((line) => [line.card.id, line.quantity])),
        [lines]
    );
    const total = totalCopies(lines);
    const atLimit = total >= PROXY_MAX_TOTAL_COPIES;

    const addCard = useCallback((card: RuleCard) => {
        setLines((current) => {
            if (totalCopies(current) >= PROXY_MAX_TOTAL_COPIES) return current;
            const existing = current.find((line) => line.card.id === card.id);
            if (existing) {
                return current.map((line) =>
                    line.card.id === card.id ? { ...line, quantity: line.quantity + 1 } : line
                );
            }
            return [...current, { card, quantity: 1 }];
        });
    }, []);

    const setQuantity = useCallback((cardId: string, quantity: number) => {
        setLines((current) => {
            if (quantity <= 0) return current.filter((line) => line.card.id !== cardId);
            const others = current
                .filter((line) => line.card.id !== cardId)
                .reduce((sum, line) => sum + line.quantity, 0);
            const clamped = Math.max(1, Math.min(quantity, PROXY_MAX_TOTAL_COPIES - others));
            return current.map((line) => (line.card.id === cardId ? { ...line, quantity: clamped } : line));
        });
    }, []);

    const removeCard = useCallback((cardId: string) => {
        setLines((current) => current.filter((line) => line.card.id !== cardId));
    }, []);

    const clearSelection = useCallback(() => setLines([]), []);

    const mergeImportedLines = useCallback((imported: ProxyLine[]) => {
        setLines((current) => {
            const merged = new Map(current.map((line) => [line.card.id, { ...line }]));
            for (const importedLine of imported) {
                const existing = merged.get(importedLine.card.id);
                if (existing) existing.quantity += importedLine.quantity;
                else merged.set(importedLine.card.id, { ...importedLine });
            }
            let runningTotal = 0;
            const capped: ProxyLine[] = [];
            for (const line of merged.values()) {
                const remaining = PROXY_MAX_TOTAL_COPIES - runningTotal;
                if (remaining <= 0) break;
                const quantity = Math.min(line.quantity, remaining);
                capped.push({ card: line.card, quantity });
                runningTotal += quantity;
            }
            return capped;
        });
    }, []);

    // --- Import da un Deck esistente (solo utenti loggati) ---
    const [selectedDeckId, setSelectedDeckId] = useState("");
    const [deckVersions, setDeckVersions] = useState<ProxyDeckVersionOption[]>([]);
    const [selectedVersionId, setSelectedVersionId] = useState("");
    const [loadingVersions, setLoadingVersions] = useState(false);
    const [importing, setImporting] = useState(false);
    const [importError, setImportError] = useState("");
    const [importNotice, setImportNotice] = useState("");

    useEffect(() => {
        if (!selectedDeckId) {
            setDeckVersions([]);
            setSelectedVersionId("");
            return;
        }
        let cancelled = false;
        setLoadingVersions(true);
        setImportError("");
        listDeckVersionsForProxy(selectedDeckId)
            .then((result) => {
                if (cancelled) return;
                if ("error" in result) {
                    setImportError(result.error);
                    setDeckVersions([]);
                    setSelectedVersionId("");
                    return;
                }
                setDeckVersions(result.versions);
                setSelectedVersionId(
                    result.versions.find((version) => version.isActive)?.id ?? result.versions[0]?.id ?? ""
                );
            })
            .catch((error: unknown) => {
                if (!cancelled) {
                    setImportError(error instanceof Error ? error.message : "Caricamento versioni non riuscito.");
                }
            })
            .finally(() => {
                if (!cancelled) setLoadingVersions(false);
            });
        return () => {
            cancelled = true;
        };
    }, [selectedDeckId]);

    async function handleImport() {
        if (!selectedDeckId || !selectedVersionId) return;
        setImporting(true);
        setImportError("");
        setImportNotice("");
        try {
            const result = await importDeckVersionForProxy(selectedDeckId, selectedVersionId);
            if ("error" in result) {
                setImportError(result.error);
                return;
            }
            mergeImportedLines(result.lines);
            setImportNotice(`Importate le carte di "${result.deckName}" (v${result.versionNumber}).`);
        } catch (error: unknown) {
            setImportError(error instanceof Error ? error.message : "Import non riuscito.");
        } finally {
            setImporting(false);
        }
    }

    return (
        <div className="vdl-builder">
            <div className="vdl-builder-layout">
                <section className="vdl-card-search" aria-labelledby="proxy-card-search">
                    <header className="vdl-catalog-bar">
                        <h2 id="proxy-card-search">Catalogo carte</h2>
                        <label className="vdl-sr-only" htmlFor="proxy-search">Cerca per nome o codice</label>
                        <input
                            id="proxy-search"
                            className="vdl-input vdl-catalog-search"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Cerca per nome o codice"
                        />
                        <label className="vdl-sr-only" htmlFor="proxy-grade">Grade</label>
                        <select
                            id="proxy-grade"
                            className="vdl-input vdl-catalog-select"
                            value={gradeFilter}
                            onChange={(event) => setGradeFilter(event.target.value)}
                        >
                            <option value="">Grade: tutti</option>
                            {[0, 1, 2, 3, 4].map((grade) => (
                                <option key={grade} value={String(grade)}>Grade {grade}</option>
                            ))}
                        </select>
                        <label className="vdl-sr-only" htmlFor="proxy-type">Tipo carta</label>
                        <select
                            id="proxy-type"
                            className="vdl-input vdl-catalog-select"
                            value={typeFilter}
                            onChange={(event) => {
                                setTypeFilter(event.target.value);
                                if (event.target.value !== "Trigger Unit") setTriggerFilter("");
                            }}
                        >
                            <option value="">Tipo: tutti</option>
                            <option value="Normal Unit">Normal Unit</option>
                            <option value="Trigger Unit">Trigger Unit</option>
                            <option value="__g_unit__">G Unit</option>
                            {["Normal Order", "Blitz Order", "Set Order", "Trigger Order", "Ride Deck Crest"].map((type) => (
                                <option key={type} value={type}>{type}</option>
                            ))}
                        </select>
                        {typeFilter === "Trigger Unit" && (
                            <>
                                <label className="vdl-sr-only" htmlFor="proxy-trigger">Tipo di trigger</label>
                                <select
                                    id="proxy-trigger"
                                    className="vdl-input vdl-catalog-select"
                                    value={triggerFilter}
                                    onChange={(event) => setTriggerFilter(event.target.value)}
                                >
                                    <option value="">Trigger: tutti</option>
                                    {[
                                        ["critical", "Critical"],
                                        ["draw", "Draw"],
                                        ["front", "Front"],
                                        ["heal", "Heal"],
                                        ["over", "Over"],
                                    ].map(([value, label]) => (
                                        <option key={value} value={value}>{label}</option>
                                    ))}
                                </select>
                            </>
                        )}
                    </header>

                    <div className="vdl-import-panel">
                        <span className="vdl-count">Importa da un Deck</span>
                        {isLoggedIn ? (
                            decks.length === 0 ? (
                                <span className="vdl-quiet">Non hai ancora Deck da importare.</span>
                            ) : (
                                <>
                                    <label className="vdl-sr-only" htmlFor="proxy-import-deck">Deck</label>
                                    <select
                                        id="proxy-import-deck"
                                        className="vdl-input"
                                        value={selectedDeckId}
                                        onChange={(event) => setSelectedDeckId(event.target.value)}
                                    >
                                        <option value="">Seleziona un Deck...</option>
                                        {decks.map((deck) => (
                                            <option key={deck.id} value={deck.id}>{deck.name}</option>
                                        ))}
                                    </select>
                                    {selectedDeckId && (
                                        <>
                                            <label className="vdl-sr-only" htmlFor="proxy-import-version">Versione</label>
                                            <select
                                                id="proxy-import-version"
                                                className="vdl-input"
                                                value={selectedVersionId}
                                                onChange={(event) => setSelectedVersionId(event.target.value)}
                                                disabled={loadingVersions || deckVersions.length === 0}
                                            >
                                                {deckVersions.map((version) => (
                                                    <option key={version.id} value={version.id}>
                                                        v{version.versionNumber}
                                                        {version.isActive ? " (attiva)" : ""}
                                                    </option>
                                                ))}
                                            </select>
                                            <button
                                                type="button"
                                                className="vdl-quiet-button"
                                                onClick={handleImport}
                                                disabled={importing || loadingVersions || !selectedVersionId}
                                            >
                                                {importing ? "Importazione..." : "Importa"}
                                            </button>
                                        </>
                                    )}
                                </>
                            )
                        ) : (
                            <span className="vdl-quiet">
                                <Link href="/login">Accedi</Link> o registrati per importare un Deck esistente.
                            </span>
                        )}
                    </div>
                    {importError && <p className="vdl-feedback vdl-feedback-error">{importError}</p>}
                    {importNotice && <p className="vdl-feedback vdl-feedback-success">{importNotice}</p>}

                    <div className="vdl-catalog-status">
                        <span>{total} / {PROXY_MAX_TOTAL_COPIES} carte selezionate</span>
                        <span className="vdl-count" aria-live="polite">
                            {searching
                                ? "Ricerca..."
                                : hasMoreCards
                                    ? `${results.length}+ carte caricate`
                                    : `${results.length} carte trovate`}
                        </span>
                    </div>

                    <div className="vdl-catalog-results" ref={catalogResultsRef}>
                        {searchError && <p className="vdl-feedback vdl-feedback-error">{searchError}</p>}
                        {results.map((card) => {
                            const selectedQuantity = linesByCardId.get(card.id) ?? 0;
                            return (
                                <article key={card.id} className={`vdl-search-card${atLimit ? " is-unavailable" : ""}`}>
                                    <div className="vdl-search-image">
                                        {card.imageUrl ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img src={card.imageUrl} alt={`Carta ${card.name}`} loading="lazy" referrerPolicy="no-referrer" />
                                        ) : (
                                            <span className="vdl-search-noimage" aria-hidden="true">Immagine non disponibile</span>
                                        )}
                                        {selectedQuantity > 0 && (
                                            <span className="vdl-card-in-deck vdl-mono">×{selectedQuantity}</span>
                                        )}
                                        <button
                                            type="button"
                                            className="vdl-card-add"
                                            onClick={() => addCard(card)}
                                            disabled={atLimit}
                                            aria-label={`Aggiungi ${card.name} alla selezione`}
                                            title={atLimit ? "Limite di 300 carte raggiunto" : `Aggiungi ${card.name}`}
                                        >
                                            +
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
                </section>

                <section className="vdl-deck-composition" aria-label="Composizione della selezione">
                    <div className="vdl-tabs" role="tablist" aria-label="Proxy Maker">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === "selection"}
                            className={activeTab === "selection" ? "is-selected" : ""}
                            onClick={() => setActiveTab("selection")}
                        >
                            Selezione <span className="vdl-mono">{total}/{PROXY_MAX_TOTAL_COPIES}</span>
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === "customize"}
                            className={activeTab === "customize" ? "is-selected" : ""}
                            onClick={() => setActiveTab("customize")}
                        >
                            Personalizzazione
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === "preview"}
                            className={activeTab === "preview" ? "is-selected" : ""}
                            onClick={() => setActiveTab("preview")}
                        >
                            Anteprima
                        </button>
                    </div>

                    {activeTab === "selection" && (
                        <>
                            {lines.length > 0 && (
                                <div className="vdl-comp-tools">
                                    <button type="button" className="vdl-quiet-button" onClick={clearSelection}>
                                        Svuota selezione
                                    </button>
                                </div>
                            )}
                            <div className="vdl-comp-body" role="tabpanel">
                                {lines.length === 0 ? (
                                    <p className="vdl-empty vdl-main-empty">
                                        Cerca le carte dal catalogo o importa un Deck per iniziare.
                                    </p>
                                ) : (
                                    <div className="vdl-line-grid">
                                        {lines.map(({ card, quantity }) => (
                                            <div className="vdl-line-tile" key={card.id}>
                                                <div className="vdl-line-image">
                                                    {card.imageUrl ? (
                                                        // eslint-disable-next-line @next/next/no-img-element
                                                        <img src={card.imageUrl} alt={`Carta ${card.name}`} loading="lazy" referrerPolicy="no-referrer" />
                                                    ) : (
                                                        <span aria-hidden="true">Immagine non disponibile</span>
                                                    )}
                                                    <span className="vdl-line-qty vdl-mono">×{quantity}</span>
                                                </div>
                                                <div className="vdl-line-info">
                                                    <strong title={card.name}>{card.name}</strong>
                                                    <span className="vdl-mono">{card.cardNumber}</span>
                                                </div>
                                                <div className="vdl-quantity-control">
                                                    <button
                                                        type="button"
                                                        aria-label={`Rimuovi una copia di ${card.name}`}
                                                        onClick={() => setQuantity(card.id, quantity - 1)}
                                                    >
                                                        −
                                                    </button>
                                                    <span className="vdl-mono">{quantity}</span>
                                                    <button
                                                        type="button"
                                                        aria-label={`Aggiungi una copia di ${card.name}`}
                                                        onClick={() => setQuantity(card.id, quantity + 1)}
                                                        disabled={atLimit}
                                                    >
                                                        +
                                                    </button>
                                                </div>
                                                <button type="button" className="vdl-quiet-button" onClick={() => removeCard(card.id)}>
                                                    Rimuovi
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </>
                    )}

                    {activeTab === "customize" && (
                        <div className="vdl-comp-body vdl-proxy-settings" role="tabpanel">
                            <section className="vdl-proxy-settings-group">
                                <h3>Layout</h3>
                                <div className="vdl-field">
                                    <label htmlFor="proxy-orientation">Orientamento pagina</label>
                                    <select
                                        id="proxy-orientation"
                                        className="vdl-input"
                                        value={settings.orientation}
                                        onChange={(event) =>
                                            updateSettings({ orientation: event.target.value === "landscape" ? "landscape" : "portrait" })
                                        }
                                    >
                                        <option value="portrait">Verticale</option>
                                        <option value="landscape">Orizzontale</option>
                                    </select>
                                </div>
                                <div className="vdl-field">
                                    <label htmlFor="proxy-margin">Margini (mm)</label>
                                    <input
                                        id="proxy-margin"
                                        type="number"
                                        className="vdl-input"
                                        min={MARGIN_MM_MIN}
                                        max={MARGIN_MM_MAX}
                                        value={settings.marginMm}
                                        onChange={(event) => updateSettings({ marginMm: Number(event.target.value) })}
                                    />
                                </div>
                                <div className="vdl-field">
                                    <label htmlFor="proxy-spacing">Spaziatura tra le carte (mm)</label>
                                    <input
                                        id="proxy-spacing"
                                        type="number"
                                        className="vdl-input"
                                        min={SPACING_MM_MIN}
                                        max={SPACING_MM_MAX}
                                        value={settings.spacingMm}
                                        onChange={(event) => updateSettings({ spacingMm: Number(event.target.value) })}
                                    />
                                </div>
                                <div className="vdl-field">
                                    <label htmlFor="proxy-per-page-mode">Carte per pagina</label>
                                    <select
                                        id="proxy-per-page-mode"
                                        className="vdl-input"
                                        value={settings.cardsPerPageMode}
                                        onChange={(event) =>
                                            updateSettings({
                                                cardsPerPageMode: event.target.value === "manual" ? "manual" : "auto",
                                                cardsPerPageManual:
                                                    event.target.value === "manual" ? settings.cardsPerPageManual ?? 9 : null,
                                            })
                                        }
                                    >
                                        <option value="auto">Automatico</option>
                                        <option value="manual">Manuale</option>
                                    </select>
                                </div>
                                {settings.cardsPerPageMode === "manual" && (
                                    <div className="vdl-field">
                                        <label htmlFor="proxy-per-page-value">Numero di carte per pagina</label>
                                        <input
                                            id="proxy-per-page-value"
                                            type="number"
                                            className="vdl-input"
                                            min={CARDS_PER_PAGE_MANUAL_MIN}
                                            max={CARDS_PER_PAGE_MANUAL_MAX}
                                            value={settings.cardsPerPageManual ?? ""}
                                            onChange={(event) => updateSettings({ cardsPerPageManual: Number(event.target.value) })}
                                        />
                                        <span className="vdl-pop-text">
                                            Verrà comunque ridotto al massimo che entra fisicamente nella pagina.
                                        </span>
                                    </div>
                                )}
                                <label className="vdl-proxy-check">
                                    <input
                                        type="checkbox"
                                        checked={settings.cropMarks}
                                        onChange={(event) => updateSettings({ cropMarks: event.target.checked })}
                                    />
                                    Mirini di taglio (crop marks) agli angoli
                                </label>
                                <label className="vdl-proxy-check">
                                    <input
                                        type="checkbox"
                                        checked={settings.cutGuides}
                                        onChange={(event) => updateSettings({ cutGuides: event.target.checked })}
                                    />
                                    Linee guida di taglio attorno a ogni carta
                                </label>
                            </section>

                            <section className="vdl-proxy-settings-group">
                                <h3>Informazioni sulla carta</h3>
                                <label className="vdl-proxy-check">
                                    <input
                                        type="checkbox"
                                        checked={settings.showName}
                                        onChange={(event) => updateSettings({ showName: event.target.checked })}
                                    />
                                    Nome della carta
                                </label>
                                <label className="vdl-proxy-check">
                                    <input
                                        type="checkbox"
                                        checked={settings.showCardNumber}
                                        onChange={(event) => updateSettings({ showCardNumber: event.target.checked })}
                                    />
                                    Numero identificativo della carta
                                </label>
                                <label className="vdl-proxy-check">
                                    <input
                                        type="checkbox"
                                        checked={settings.watermarkProxy}
                                        onChange={(event) => updateSettings({ watermarkProxy: event.target.checked })}
                                    />
                                    Watermark &quot;PROXY&quot;
                                </label>
                                <div className="vdl-field">
                                    <label htmlFor="proxy-custom-text">Testo personalizzato (opzionale)</label>
                                    <input
                                        id="proxy-custom-text"
                                        type="text"
                                        className="vdl-input"
                                        maxLength={CUSTOM_TEXT_MAX_LENGTH}
                                        value={settings.customText}
                                        onChange={(event) => updateSettings({ customText: event.target.value })}
                                        placeholder="Es. nome del torneo o del proprietario"
                                    />
                                </div>
                            </section>
                        </div>
                    )}

                    {activeTab === "preview" && (
                        <div className="vdl-comp-body" role="tabpanel">
                            <ProxyPreview lines={lines} settings={settings} />
                            <p className="vdl-pop-text vdl-proxy-print-note">
                                In stampa, imposta la scala al 100% e disattiva &quot;Adatta alla pagina&quot; (Fit to page).
                            </p>
                            <div className="vdl-comp-tools">
                                <button type="button" className="vdl-btn" disabled title="Disponibile al passo 3">
                                    Esporta PDF
                                </button>
                            </div>
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}