"use client";

import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  MIN_MATCHES,
  cumulativeSeries,
  filterPeriod,
  formatRate,
  summarize,
  type MatchRecord,
  type TrendPeriod,
  type TrendPoint,
} from "@/lib/matchup-stats";
import { formatLocal } from "./local-time";
import type { MatchupRow } from "./types";

const ACCENT = "#4da3c2";
const MUTED = "#868c95";
const LINE_COLOR = "#262a30";

const PERIODS: { value: TrendPeriod; label: string }[] = [
  { value: "all", label: "Tutto" },
  { value: "30d", label: "Ultimi 30 giorni" },
  { value: "90d", label: "Ultimi 90 giorni" },
  { value: "last20", label: "Ultimi 20 match" },
];

export default function TrendTab({
  matchups,
  matches,
}: {
  matchups?: MatchupRow[];
  matches: MatchRecord[];
}) {
  const [subject, setSubject] = useState("deck");
  const [period, setPeriod] = useState<TrendPeriod>("all");
  const [now, setNow] = useState(() => Date.now());

  const considered = useMemo(() => {
    const subjectMatches =
      subject === "deck" ? matches : matches.filter((match) => match.matchupId === subject);
    return filterPeriod(subjectMatches, period, now);
  }, [matches, subject, period, now]);
  const series = useMemo(() => cumulativeSeries(considered), [considered]);
  const summary = useMemo(() => summarize(considered), [considered]);

  return (
    <div className="vdl-mu-section">
      <div className="vdl-mu-toolbar">
        {matchups && (
        <div className="vdl-field">
          <label htmlFor="trend-subject">Mostra</label>
          <select
            id="trend-subject"
            className="vdl-input"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
          >
            <option value="deck">Tutto il deck</option>
            {matchups.map((matchup) => (
              <option key={matchup.id} value={matchup.id}>
                {matchup.archetypeName}
                {matchup.archivedAt ? " (archiviato)" : ""}
              </option>
            ))}
          </select>
        </div>
        )}
        <div className="vdl-field">
          <label htmlFor="trend-period">Periodo</label>
          <select
            id="trend-period"
            className="vdl-input"
            value={period}
            onChange={(event) => {
              setPeriod(event.target.value as TrendPeriod);
              setNow(Date.now());
            }}
          >
            {PERIODS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="vdl-an-summary">
        <div className="vdl-an-stat">
          <span>Vittorie</span>
          <strong className="vdl-mono">{summary.wins}</strong>
        </div>
        <div className="vdl-an-stat">
          <span>Sconfitte</span>
          <strong className="vdl-mono">{summary.losses}</strong>
        </div>
        <div className="vdl-an-stat">
          <span>Match considerati</span>
          <strong className="vdl-mono">{summary.total}</strong>
        </div>
        <div className="vdl-an-stat">
          <span>Win rate</span>
          <strong className="vdl-mono">{formatRate(summary.winRate)}</strong>
          <small>{summary.total} match</small>
        </div>
      </div>

      {series.length === 0 ? (
        <p className="vdl-empty">Nessun match per i filtri selezionati.</p>
      ) : (
        <>
          <p className="vdl-count">
            Win rate cumulativo calcolato sui match considerati, in ordine cronologico.
            {summary.total < MIN_MATCHES &&
              ` Con meno di ${MIN_MATCHES} match l'andamento è poco indicativo.`}
          </p>
          <div
            className="vdl-mu-chart"
            role="img"
            aria-label={`Win rate cumulativo su ${summary.total} match: ${formatRate(summary.winRate)} finale`}
          >
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={series} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
                <CartesianGrid stroke={LINE_COLOR} vertical={false} />
                <XAxis
                  dataKey="index"
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={{ stroke: LINE_COLOR }}
                  tick={{ fill: MUTED, fontSize: 11 }}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tickFormatter={(value: number) => `${value}%`}
                  width={44}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: MUTED, fontSize: 11 }}
                />
                <ReferenceLine y={50} stroke={MUTED} strokeDasharray="3 3" />
                <Tooltip
                  cursor={{ stroke: MUTED, strokeDasharray: "3 3" }}
                  content={({ active, payload }) => {
                    const point = payload?.[0]?.payload as TrendPoint | undefined;
                    if (!active || !point) return null;
                    return (
                      <div className="vdl-mu-tooltip">
                        <strong>Match {point.index}</strong>
                        <span>{formatLocal(point.playedAt)}</span>
                        <span>{point.result === "won" ? "Vinto" : "Perso"}</span>
                        <span className="vdl-mono">
                          {formatRate(point.winRate)} ({point.wins}/{point.total})
                        </span>
                      </div>
                    );
                  }}
                />
                <Line
                  type="linear"
                  dataKey="winRate"
                  stroke={ACCENT}
                  strokeWidth={2}
                  dot={series.length <= 40}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  );
}