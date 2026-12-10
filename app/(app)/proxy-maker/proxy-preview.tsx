"use client";

import { useEffect, useMemo, useState } from "react";
import {
    CARD_HEIGHT_MM,
    CARD_WIDTH_MM,
    computeProxyPages,
    type ProxySettings,
} from "@/lib/proxy-layout";
import type { ProxyLine } from "./types";

function CropMarks() {
    return (
        <>
            <span className="vdl-proxy-crop vdl-proxy-crop-tl" aria-hidden="true" />
            <span className="vdl-proxy-crop vdl-proxy-crop-tr" aria-hidden="true" />
            <span className="vdl-proxy-crop vdl-proxy-crop-bl" aria-hidden="true" />
            <span className="vdl-proxy-crop vdl-proxy-crop-br" aria-hidden="true" />
        </>
    );
}

export default function ProxyPreview({
    lines,
    settings,
}: {
    lines: ProxyLine[];
    settings: ProxySettings;
}) {
    const layout = useMemo(() => computeProxyPages(lines, settings), [lines, settings]);
    const [pageIndex, setPageIndex] = useState(0);
    const pageCount = layout.ok ? layout.pages.length : 0;

    useEffect(() => {
        if (pageIndex >= pageCount) setPageIndex(Math.max(0, pageCount - 1));
    }, [pageCount, pageIndex]);

    if (!layout.ok) {
        return <p className="vdl-feedback vdl-feedback-error">{layout.error}</p>;
    }

    if (lines.length === 0) {
        return (
            <p className="vdl-empty vdl-main-empty">
                Nessuna carta selezionata: aggiungi delle carte nella scheda Selezione.
            </p>
        );
    }

    const page = layout.pages[pageIndex] ?? { cards: [] };
    const cardWidthPct = (CARD_WIDTH_MM / layout.pageWidthMm) * 100;
    const cardHeightPct = (CARD_HEIGHT_MM / layout.pageHeightMm) * 100;

    return (
        <div className="vdl-proxy-preview">
            <div className="vdl-catalog-status">
                <span>
                    {layout.totalCards} carte · {layout.columns}×{layout.rows} per pagina · {pageCount}{" "}
                    {pageCount === 1 ? "pagina" : "pagine"}
                </span>
            </div>

            <div
                className="vdl-proxy-page"
                style={{ aspectRatio: `${layout.pageWidthMm} / ${layout.pageHeightMm}` }}
            >
                {page.cards.map((placed, index) => {
                    const leftPct = (placed.xMm / layout.pageWidthMm) * 100;
                    const topPct = (placed.yMm / layout.pageHeightMm) * 100;
                    const showCaption = settings.showName || settings.showCardNumber;
                    return (
                        <div
                            key={`${placed.card.id}-${index}`}
                            className={`vdl-proxy-card${settings.cutGuides ? " has-cut-guide" : ""}`}
                            style={{
                                left: `${leftPct}%`,
                                top: `${topPct}%`,
                                width: `${cardWidthPct}%`,
                                height: `${cardHeightPct}%`,
                            }}
                        >
                            {placed.card.imageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={placed.card.imageUrl} alt={placed.card.name} loading="lazy" referrerPolicy="no-referrer" />
                            ) : (
                                <span className="vdl-proxy-noimage">{placed.card.name}</span>
                            )}
                            {settings.watermarkProxy && <span className="vdl-proxy-watermark">PROXY</span>}
                            {showCaption && (
                                <div className="vdl-proxy-caption">
                                    {settings.showName && <span>{placed.card.name}</span>}
                                    {settings.showCardNumber && <span className="vdl-mono">{placed.card.cardNumber}</span>}
                                </div>
                            )}
                            {settings.customText && <div className="vdl-proxy-custom-text">{settings.customText}</div>}
                            {settings.cropMarks && <CropMarks />}
                        </div>
                    );
                })}
            </div>

            {pageCount > 1 && (
                <div className="vdl-pager">
                    <button
                        type="button"
                        className="vdl-pager-btn"
                        disabled={pageIndex === 0}
                        onClick={() => setPageIndex((value) => Math.max(0, value - 1))}
                        aria-label="Pagina precedente"
                    >
                        ←
                    </button>
                    <span className="vdl-mono">
                        Pagina {pageIndex + 1} di {pageCount}
                    </span>
                    <button
                        type="button"
                        className="vdl-pager-btn"
                        disabled={pageIndex >= pageCount - 1}
                        onClick={() => setPageIndex((value) => Math.min(pageCount - 1, value + 1))}
                        aria-label="Pagina successiva"
                    >
                        →
                    </button>
                </div>
            )}
        </div>
    );
}