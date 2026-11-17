"use client";

import { useState } from "react";
import type { MatchRecord } from "@/lib/matchup-stats";
import MatchTab from "./match-tab";
import MatchupTab from "./matchup-tab";
import MatrixTab from "./matrix-tab";
import TrendTab from "./trend-tab";
import type { MatchupRow, NoteRow, VersionRow } from "./types";

type Tab = "matrix" | "matchups" | "matches" | "trend";

const TABS: { value: Tab; label: string }[] = [
  { value: "matrix", label: "Matrice" },
  { value: "matchups", label: "Matchup" },
  { value: "matches", label: "Match" },
  { value: "trend", label: "Andamento" },
];

export default function MatchupsView({
  deckId,
  versions,
  matchups,
  matches,
  notes,
  nations,
}: {
  deckId: string;
  versions: VersionRow[];
  matchups: MatchupRow[];
  matches: MatchRecord[];
  notes: NoteRow[];
  nations: string[];
}) {
  const [tab, setTab] = useState<Tab>("matrix");
  const [selectedMatchupId, setSelectedMatchupId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  function openMatchup(id: string) {
    setSelectedMatchupId(id);
    setTab("matchups");
  }

  return (
    <div className="vdl-mu">
      <div className="vdl-tabs" role="tablist" aria-label="Sezioni Matchups">
        {TABS.map((item) => (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={tab === item.value}
            className={tab === item.value ? "is-selected" : ""}
            onClick={() => setTab(item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="vdl-mu-panel" role="tabpanel">
        {tab === "matrix" && (
          <MatrixTab
            versions={versions}
            matchups={matchups}
            matches={matches}
            showArchived={showArchived}
            onShowArchived={setShowArchived}
            onOpen={openMatchup}
          />
        )}
        {tab === "matchups" && (
          <MatchupTab
            deckId={deckId}
            matchups={matchups}
            matches={matches}
            nations={nations}
            selectedId={selectedMatchupId}
            onSelect={setSelectedMatchupId}
          />
        )}
        {tab === "matches" && (
          <MatchTab
            deckId={deckId}
            versions={versions}
            matchups={matchups}
            matches={matches}
            notes={notes}
          />
        )}
        {tab === "trend" && <TrendTab matchups={matchups} matches={matches} />}
      </div>
    </div>
  );
}