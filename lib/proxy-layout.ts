import type { RuleCard } from "@/lib/deck-rules";

// Riga di selezione del Proxy Maker: la quantita' e' di STAMPA, indipendente da
// eventuali regole di costruzione del Deck. Definita qui (modulo di libreria neutro)
// e ri-esportata da app/(app)/proxy-maker/types.ts, cosi' lib/ non dipende da una
// cartella di route.
export type ProxyLine = { card: RuleCard; quantity: number };

// Dimensione fisica reale di una carta Cardfight!! Vanguard: 59x86mm (lo stesso
// rapporto gia' usato in tutta l'app, aspect-ratio: 59/86 su .vdl-card-img e simili).
export const CARD_WIDTH_MM = 59;
export const CARD_HEIGHT_MM = 86;

// Unico formato pagina richiesto dalla specifica.
export const PAGE_SIZE_MM = { width: 210, height: 297 } as const; // A4

export const MARGIN_MM_MIN = 0;
export const MARGIN_MM_MAX = 25;
export const SPACING_MM_MIN = 0;
export const SPACING_MM_MAX = 15;
export const CARDS_PER_PAGE_MANUAL_MIN = 1;
export const CARDS_PER_PAGE_MANUAL_MAX = 40;
export const CUSTOM_TEXT_MAX_LENGTH = 60;

export type PageOrientation = "portrait" | "landscape";
export type CardsPerPageMode = "auto" | "manual";

export type ProxySettings = {
    orientation: PageOrientation;
    marginMm: number;
    spacingMm: number;
    cardsPerPageMode: CardsPerPageMode;
    cardsPerPageManual: number | null; // usato solo se cardsPerPageMode === "manual"
    cropMarks: boolean;
    cutGuides: boolean;
    showName: boolean;
    showCardNumber: boolean;
    watermarkProxy: boolean;
    customText: string;
};

export const DEFAULT_PROXY_SETTINGS: ProxySettings = {
    orientation: "portrait",
    marginMm: 10,
    spacingMm: 2,
    cardsPerPageMode: "auto",
    cardsPerPageManual: null,
    cropMarks: false,
    cutGuides: false,
    showName: true,
    showCardNumber: true,
    watermarkProxy: false,
    customText: "",
};

function clampNumber(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) return min;
    return Math.min(max, Math.max(min, value));
}

/**
 * Riporta le impostazioni nei range ammessi. Usata sia lato client (appena l'utente
 * modifica un campo) sia lato server (al passo 3, prima di generare il PDF: non ci si
 * fida mai dei valori ricevuti dal client).
 */
export function clampProxySettings(settings: ProxySettings): ProxySettings {
    const cardsPerPageManual =
        settings.cardsPerPageMode === "manual" && settings.cardsPerPageManual
            ? Math.round(
                clampNumber(settings.cardsPerPageManual, CARDS_PER_PAGE_MANUAL_MIN, CARDS_PER_PAGE_MANUAL_MAX)
            )
            : null;
    return {
        orientation: settings.orientation === "landscape" ? "landscape" : "portrait",
        marginMm: clampNumber(settings.marginMm, MARGIN_MM_MIN, MARGIN_MM_MAX),
        spacingMm: clampNumber(settings.spacingMm, SPACING_MM_MIN, SPACING_MM_MAX),
        cardsPerPageMode: settings.cardsPerPageMode === "manual" ? "manual" : "auto",
        cardsPerPageManual,
        cropMarks: Boolean(settings.cropMarks),
        cutGuides: Boolean(settings.cutGuides),
        showName: Boolean(settings.showName),
        showCardNumber: Boolean(settings.showCardNumber),
        watermarkProxy: Boolean(settings.watermarkProxy),
        customText: settings.customText.slice(0, CUSTOM_TEXT_MAX_LENGTH),
    };
}

export type PlacedCard = {
    card: RuleCard;
    xMm: number;
    yMm: number;
};

export type ProxyPage = { cards: PlacedCard[] };

export type ProxyLayoutResult =
    | {
        ok: true;
        pages: ProxyPage[];
        columns: number;
        rows: number;
        perPage: number;
        pageWidthMm: number;
        pageHeightMm: number;
        totalCards: number;
    }
    | { ok: false; error: string };

/**
 * Calcola, in millimetri, la posizione di ogni copia carta su ogni pagina A4.
 * Modulo puro (nessun accesso a DOM/rete): usato sia dall'anteprima client
 * (convertito in percentuali via CSS) sia, al passo 3, dalla route di export
 * (convertito in punti PDF), cosi' anteprima e PDF restano sempre allineati.
 */
export function computeProxyPages(
    lines: readonly ProxyLine[],
    rawSettings: ProxySettings
): ProxyLayoutResult {
    const settings = clampProxySettings(rawSettings);
    const pageWidthMm =
        settings.orientation === "portrait" ? PAGE_SIZE_MM.width : PAGE_SIZE_MM.height;
    const pageHeightMm =
        settings.orientation === "portrait" ? PAGE_SIZE_MM.height : PAGE_SIZE_MM.width;
    const usableWidth = pageWidthMm - 2 * settings.marginMm;
    const usableHeight = pageHeightMm - 2 * settings.marginMm;

    if (usableWidth < CARD_WIDTH_MM || usableHeight < CARD_HEIGHT_MM) {
        return {
            ok: false,
            error: "I margini impostati non lasciano spazio sufficiente per una carta su questa pagina.",
        };
    }

    const columns = Math.floor((usableWidth + settings.spacingMm) / (CARD_WIDTH_MM + settings.spacingMm));
    const rows = Math.floor((usableHeight + settings.spacingMm) / (CARD_HEIGHT_MM + settings.spacingMm));
    const autoMax = columns * rows;
    const perPage =
        settings.cardsPerPageMode === "manual" && settings.cardsPerPageManual
            ? Math.max(1, Math.min(settings.cardsPerPageManual, autoMax))
            : autoMax;

    const gridWidth = columns * CARD_WIDTH_MM + (columns - 1) * settings.spacingMm;
    const gridHeight = rows * CARD_HEIGHT_MM + (rows - 1) * settings.spacingMm;
    const offsetX = settings.marginMm + (usableWidth - gridWidth) / 2;
    const offsetY = settings.marginMm + (usableHeight - gridHeight) / 2;

    const instances: RuleCard[] = [];
    for (const line of lines) {
        for (let i = 0; i < line.quantity; i++) instances.push(line.card);
    }

    const pages: ProxyPage[] = [];
    for (let start = 0; start < instances.length; start += perPage) {
        const slice = instances.slice(start, start + perPage);
        const cards: PlacedCard[] = slice.map((card, index) => {
            const col = index % columns;
            const row = Math.floor(index / columns);
            return {
                card,
                xMm: offsetX + col * (CARD_WIDTH_MM + settings.spacingMm),
                yMm: offsetY + row * (CARD_HEIGHT_MM + settings.spacingMm),
            };
        });
        pages.push({ cards });
    }
    if (pages.length === 0) pages.push({ cards: [] });

    return {
        ok: true,
        pages,
        columns,
        rows,
        perPage,
        pageWidthMm,
        pageHeightMm,
        totalCards: instances.length,
    };
}