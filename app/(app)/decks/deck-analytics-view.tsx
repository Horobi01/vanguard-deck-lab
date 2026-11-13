"use client";

import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import {
  percentOf,
  type DeckAnalytics,
  type DistributionEntry,
} from "@/lib/deck-analytics";

const ACCENT = "#4da3c2";
const MUTED = "#868c95";
const TEXT = "#e4e6e9";
const ROW_HEIGHT = 26;

const TRIGGER_COLORS: Record<string, string> = {
  critical: "#d78a80",
  draw: "#4da3c2",
  front: "#d3b66f",
  heal: "#8db9a0",
  over: "#a99fc9",
  unclassified: "#868c95",
};

function formatPercent(value: number): string {
  return `${(Math.round(value * 10) / 10).toString().replace(".", ",")}%`;
}

function BarList({
  entries,
  colorFor,
}: {
  entries: DistributionEntry[];
  colorFor?: (entry: DistributionEntry) => string;
}) {
  const data = entries.map((entry) => ({
    key: entry.key,
    label: entry.label,
    count: entry.count,
    caption: `${entry.count} · ${formatPercent(entry.percent)}`,
    color: colorFor ? colorFor(entry) : ACCENT,
  }));

  return (
    <div
      className="vdl-an-chart"
      role="img"
      aria-label={entries
        .map((entry) => `${entry.label}: ${entry.count} (${formatPercent(entry.percent)})`)
        .join(", ")}
    >
      <ResponsiveContainer width="100%" height={data.length * ROW_HEIGHT + 4}>
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 2, right: 76, bottom: 2, left: 0 }}
          barCategoryGap={6}
        >
          <XAxis
            type="number"
            hide
            domain={[0, (dataMax: number) => Math.max(dataMax, 1)]}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={104}
            tickLine={false}
            axisLine={false}
            interval={0}
            tick={{ fill: MUTED, fontSize: 12 }}
          />
          <Bar dataKey="count" barSize={12} isAnimationActive={false}>
            {data.map((item) => (
              <Cell key={item.key} fill={item.color} />
            ))}
            <LabelList dataKey="caption" position="right" fill={TEXT} fontSize={11} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function Stat({
  label,
  value,
  note,
}: {
  label: string;
  value: string | number;
  note?: string;
}) {
  return (
    <div className="vdl-an-stat">
      <span>{label}</span>
      <strong className="vdl-mono">{value}</strong>
      {note && <small>{note}</small>}
    </div>
  );
}

export default function DeckAnalyticsView({ analytics }: { analytics: DeckAnalytics }) {
  const { mainTotal } = analytics;
  const hasCards = mainTotal > 0;

  return (
    <div className="vdl-an">
      <div className="vdl-an-summary">
        <Stat label="Main Deck" value={`${mainTotal}/50`} />
        <Stat label="Ride Deck" value={`${analytics.rideTotal}/5`} />
        <Stat
          label="Trigger"
          value={analytics.triggerTotal}
          note={
            hasCards
              ? `${formatPercent(percentOf(analytics.triggerTotal, mainTotal))} del Main Deck`
              : undefined
          }
        />
        <Stat
          label="Perfect Guard"
          value={analytics.perfectGuards}
          note={
            hasCards
              ? `${formatPercent(percentOf(analytics.perfectGuards, mainTotal))} del Main Deck`
              : undefined
          }
        />
      </div>

      {!hasCards ? (
        <p className="vdl-empty">
          Il Main Deck è vuoto: aggiungi carte per vedere le statistiche.
        </p>
      ) : (
        <div className="vdl-an-grid">
          <section className="vdl-an-section" aria-label="Distribuzione per Grade">
            <h3>Grade</h3>
            <BarList entries={analytics.grades} />
          </section>

          <section className="vdl-an-section" aria-label="Distribuzione dei Trigger">
            <h3>Trigger</h3>
            <BarList
              entries={analytics.triggers}
              colorFor={(entry) => TRIGGER_COLORS[entry.key] ?? ACCENT}
            />
          </section>

          <section className="vdl-an-section" aria-label="Distribuzione per tipo di carta">
            <h3>Tipo carta</h3>
            <BarList entries={analytics.types} />
          </section>

          <section className="vdl-an-section" aria-label="Unit e Order">
            <h3>Unit e Order</h3>
            <BarList entries={analytics.unitsAndOrders} />
          </section>

          <section className="vdl-an-section vdl-an-wide" aria-label="Frequenza delle carte">
            <h3>Frequenza carte</h3>
            <table className="vdl-an-table">
              <thead>
                <tr>
                  <th scope="col">Carta</th>
                  <th scope="col" className="vdl-an-num">Copie</th>
                  <th scope="col" className="vdl-an-num">% del Main Deck</th>
                </tr>
              </thead>
              <tbody>
                {analytics.frequency.map((line) => (
                  <tr key={line.cardId}>
                    <td>
                      {line.name}
                      <span className="vdl-an-code vdl-mono">{line.cardNumber}</span>
                    </td>
                    <td className="vdl-an-num vdl-mono">{line.quantity}</td>
                    <td className="vdl-an-num vdl-mono">{formatPercent(line.percent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </div>
  );
}