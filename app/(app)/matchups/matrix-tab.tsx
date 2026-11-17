"use client";

import { useMemo, useState } from "react";
import {
  FAVORABLE_FROM,
  MIN_MATCHES,
  UNFAVORABLE_BELOW,
  formatRate,
  lastPlayedAt,
  matrixTone,
  summarize,
  type MatchRecord,
  type MatchSummary,
  type MatrixTone,
} from "@/lib/matchup-stats";
import LocalTime from "./local-time";
import { Rate, ToneDot } from "./stat-parts";
import type { MatchupRow, VersionRow } from "./types";

type SortKey = "best" | "worst" | "most" | "recent";

type Row = {
  matchup: MatchupRow;
  summary: MatchSummary;
  tone: MatrixTone;
  last: string | null;
};

const SORT_LABELS: Record<SortKey, string> = {
  best: "Win rate più alto",
  worst: "Win rate più basso",
  most: "Più giocati",
  recent: "Match più recente",
};

// I valori assenti vanno sempre in fondo.
function compareNullable(a: number | null, b: number | null, descending: boolean): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return descending ? b - a : a - b;
}

function comparator(sort: SortKey) {
  return (a: Row, b: Row): number => {
    let result = 0;
    if (sort === "best") {
      result = compareNullable(a.summary.winRate, b.summary.winRate, true);
    } else if (sort === "worst") {
      result = compareNullable(a.summary.winRate, b.summary.winRate, false);
    } else if (sort === "recent") {
      result = compareNullable(
        a.last ? Date.parse(a.last) : null,
        b.last ? Date.parse(b.last) : null,
        true
      );
    }
    return (
      result ||
      b.summary.total - a.summary.total ||
      a.matchup.archetypeName.localeCompare(b.matchup.archetypeName)
    );
  };
}

export default function MatrixTab({
  versions,
  matchups,
  matches,
  showArchived,
  onShowArchived,
  onOpen,
}: {
  versions: VersionRow[];
  matchups: MatchupRow[];
  matches: MatchRecord[];
  showArchived: boolean;
  onShowArchived: (value: boolean) => void;
  onOpen: (id: string) => void;
}) {
  const [versionFilter, setVersionFilter] = useState("all");
  const [sort, setSort] = useState<SortKey>("best");

  const scoped = useMemo(
    () =>
      versionFilter === "all"
        ? matches
        : matches.filter((match) => match.versionId === versionFilter),
    [matches, versionFilter]
  );
  const overall = useMemo(() => summarize(scoped), [scoped]);

  const rows = useMemo(() => {
    const byMatchup = new Map<string, MatchRecord[]>();
    for (const match of scoped) {
      const list = byMatchup.get(match.matchupId);
      if (list) list.push(match);
      else byMatchup.set(match.matchupId, [match]);
    }
    return matchups
      .filter((matchup) => showArchived || !matchup.archivedAt)
      .map((matchup): Row => {
        const own = byMatchup.get(matchup.id) ?? [];
        const summary = summarize(own);
        return { matchup, summary, tone: matrixTone(summary), last: lastPlayedAt(own) };
      })
      .sort(comparator(sort));
  }, [matchups, scoped, showArchived, sort]);

  return (
    <div className="vdl-mu-section">
      <div className="vdl-mu-toolbar">
        <div className="vdl-field">
          <label htmlFor="matrix-version">Versione</label>
          <select
            id="matrix-version"
            className="vdl-input"
            value={versionFilter}
            onChange={(event) => setVersionFilter(event.target.value)}
          >
            <option value="all">Tutte le versioni</option>
            {versions.map((version) => (
              <option key={version.id} value={version.id}>
                v{version.versionNumber}
                {version.isActive ? " · attiva" : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="vdl-field">
          <label htmlFor="matrix-sort">Ordina per</label>
          <select
            id="matrix-sort"
            className="vdl-input"
            value={sort}
            onChange={(event) => setSort(event.target.value as SortKey)}
          >
            {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
              <option key={key} value={key}>
                {SORT_LABELS[key]}
              </option>
            ))}
          </select>
        </div>
        <label className="vdl-mu-check">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(event) => onShowArchived(event.target.checked)}
          />
          Mostra archiviati
        </label>
      </div>

      <div className="vdl-an-summary">
        <div className="vdl-an-stat">
          <span>Match</span>
          <strong className="vdl-mono">{overall.total}</strong>
        </div>
        <div className="vdl-an-stat">
          <span>Vittorie</span>
          <strong className="vdl-mono">{overall.wins}</strong>
        </div>
        <div className="vdl-an-stat">
          <span>Sconfitte</span>
          <strong className="vdl-mono">{overall.losses}</strong>
        </div>
        <div className="vdl-an-stat">
          <span>Win rate match</span>
          <strong className="vdl-mono">{formatRate(overall.winRate)}</strong>
          <small>{overall.total} match</small>
        </div>
        <div className="vdl-an-stat">
          <span>Win rate dado</span>
          <strong className="vdl-mono">{formatRate(overall.diceWinRate)}</strong>
          <small>{overall.total} lanci</small>
        </div>
      </div>

      <p className="vdl-mu-legend">
        <span><ToneDot tone="favorable" /> da {FAVORABLE_FROM}%</span>
        <span><ToneDot tone="even" /> {UNFAVORABLE_BELOW}–54,99%</span>
        <span><ToneDot tone="unfavorable" /> sotto {UNFAVORABLE_BELOW}%</span>
        <span><ToneDot tone="insufficient" /> meno di {MIN_MATCHES} match</span>
      </p>

      {rows.length === 0 ? (
        <p className="vdl-empty">
          Nessun matchup da mostrare. Crea un matchup dalla scheda Matchup o registra un match.
        </p>
      ) : (
        <div className="vdl-mu-table-wrap">
          <table className="vdl-an-table vdl-mu-table">
            <thead>
              <tr>
                <th scope="col">Archetipo</th>
                <th scope="col">Win rate match</th>
                <th scope="col" className="vdl-an-num">V–S</th>
                <th scope="col">Win rate dado</th>
                <th scope="col">Per primo</th>
                <th scope="col">Per secondo</th>
                <th scope="col">Ultimo match</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.matchup.id}>
                  <td>
                    <button
                      type="button"
                      className="vdl-mu-link"
                      onClick={() => onOpen(row.matchup.id)}
                    >
                      {row.matchup.archetypeName}
                    </button>
                    {row.matchup.archivedAt && <span className="vdl-mu-badge">Archiviato</span>}
                    {(row.matchup.representativeVanguard || row.matchup.opponentNation) && (
                      <span className="vdl-an-code">
                        {[row.matchup.representativeVanguard, row.matchup.opponentNation]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    )}
                  </td>
                  <td>
                    <span className="vdl-mu-rate">
                      <ToneDot tone={row.tone} />
                      {row.summary.total === 0 ? (
                        <span className="vdl-mu-muted">— · 0 match</span>
                      ) : (
                        <Rate wins={row.summary.wins} total={row.summary.total} label />
                      )}
                    </span>
                  </td>
                  <td className="vdl-an-num vdl-mono">
                    {row.summary.wins}–{row.summary.losses}
                  </td>
                  <td>
                    <Rate wins={row.summary.diceWins} total={row.summary.total} />
                  </td>
                  <td>
                    <Rate wins={row.summary.first.wins} total={row.summary.first.total} />
                  </td>
                  <td>
                    <Rate wins={row.summary.second.wins} total={row.summary.second.total} />
                  </td>
                  <td>{row.last ? <LocalTime iso={row.last} /> : <span className="vdl-mu-muted">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}