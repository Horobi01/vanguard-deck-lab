import {
  MIN_MATCHES,
  formatRate,
  type MatrixTone,
  type Outcome,
} from "@/lib/matchup-stats";

export const TONE_LABELS: Record<MatrixTone, string> = {
  insufficient: "Dati insufficienti",
  unfavorable: "Sfavorevole",
  even: "In equilibrio",
  favorable: "Favorevole",
};

export function ToneDot({ tone }: { tone: MatrixTone }) {
  return (
    <span
      className={`vdl-tone-dot vdl-tone-${tone}`}
      role="img"
      aria-label={TONE_LABELS[tone]}
      title={TONE_LABELS[tone]}
    />
  );
}

// Percentuale sempre accompagnata dal numero di match; attenuata se il campione è piccolo.
export function Rate({
  wins,
  total,
  label,
}: {
  wins: number;
  total: number;
  label?: boolean;
}) {
  if (total === 0) return <span className="vdl-mu-muted">—</span>;
  return (
    <span className={total < MIN_MATCHES ? "vdl-mu-muted" : undefined}>
      <span className="vdl-mono">{formatRate((wins / total) * 100)}</span>
      <span className="vdl-mu-count vdl-mono">
        {label ? `· ${total} match` : `(${wins}/${total})`}
      </span>
    </span>
  );
}

export function RecentChips({ results }: { results: Outcome[] }) {
  if (results.length === 0) return <span className="vdl-mu-muted">—</span>;
  return (
    <span className="vdl-mu-chips">
      {results.map((result, index) => (
        <span key={index} className={`vdl-mu-chip vdl-mu-chip-${result}`}>
          {result === "won" ? "V" : "S"}
        </span>
      ))}
    </span>
  );
}