"use client";

import { useRouter } from "next/navigation";

type DeckOption = { id: string; name: string };
type VersionOption = { id: string; version_number: number; is_active: boolean };

export default function AnalyticsPicker({
  decks,
  versions,
  deckId,
  versionId,
  basePath = "/analytics",
  showVersion = true,
}: {
  decks: DeckOption[];
  versions: VersionOption[];
  deckId: string;
  versionId: string | null;
  basePath?: string;
  showVersion?: boolean;
}) {
  const router = useRouter();

  return (
    <div className="vdl-an-picker">
      <div className="vdl-field">
        <label htmlFor="analytics-deck">Deck</label>
        <select
          id="analytics-deck"
          className="vdl-input"
          value={deckId}
          onChange={(event) => router.push(`${basePath}?deck=${event.target.value}`)}
        >
          {decks.map((deck) => (
            <option key={deck.id} value={deck.id}>
              {deck.name}
            </option>
          ))}
        </select>
      </div>
      {showVersion && (
        <div className="vdl-field">
          <label htmlFor="analytics-version">Versione</label>
          <select
            id="analytics-version"
            className="vdl-input"
            value={versionId ?? ""}
            disabled={versions.length === 0}
            onChange={(event) =>
              router.push(`${basePath}?deck=${deckId}&version=${event.target.value}`)
            }
          >
            {versions.length === 0 && <option value="">Nessuna versione</option>}
            {versions.map((version) => (
              <option key={version.id} value={version.id}>
                v{version.version_number}
                {version.is_active ? " · attiva" : ""}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}