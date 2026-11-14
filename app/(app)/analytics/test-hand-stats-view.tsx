import type { TestHandStats } from "@/lib/test-hand-stats";
import CardHover from "./card-hover";

function formatNumber(value: number): string {
  return (Math.round(value * 10) / 10).toString().replace(".", ",");
}

function formatPercent(value: number): string {
  return `${formatNumber(value)}%`;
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

export default function TestHandStatsView({ stats }: { stats: TestHandStats }) {
  return (
    <section className="vdl-deck-section" aria-label="Test Hand salvati">
      <h2 className="vdl-section-title">Test Hand salvati</h2>

      {stats.total === 0 ? (
        <p className="vdl-empty">Nessun Test Hand salvato per questa versione.</p>
      ) : (
        <>
          <div className="vdl-an-summary">
            <Stat label="Mani salvate" value={stats.total} />
            <Stat
              label="Mano tenuta"
              value={stats.kept}
              note={`${formatPercent((stats.kept / stats.total) * 100)} delle mani`}
            />
            <Stat
              label="Mano cambiata"
              value={stats.changed}
              note={`${formatPercent((stats.changed / stats.total) * 100)} delle mani`}
            />
            <Stat
              label="Carte cambiate per mano"
              value={formatNumber(stats.averageChanged)}
              note="media su tutte le mani"
            />
          </div>

          <div className="vdl-an-grid">
            <section className="vdl-an-section" aria-label="Grade nella mano iniziale">
              <h3>Almeno un Grade nella mano iniziale</h3>
              <table className="vdl-an-table">
                <thead>
                  <tr>
                    <th scope="col">Grade</th>
                    <th scope="col" className="vdl-an-num">Mani</th>
                    <th scope="col" className="vdl-an-num">% delle mani</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.grades.map((grade) => (
                    <tr key={grade.label}>
                      <td>{grade.label}</td>
                      <td className="vdl-an-num vdl-mono">{grade.count}</td>
                      <td className="vdl-an-num vdl-mono">{formatPercent(grade.percent)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="vdl-an-section vdl-an-wide" aria-label="Carte in mano e mulligan">
              <h3>Carte nella mano iniziale e al mulligan</h3>
              <table className="vdl-an-table">
                <thead>
                  <tr>
                    <th scope="col">Carta</th>
                    <th scope="col" className="vdl-an-num">Mani con la carta</th>
                    <th scope="col" className="vdl-an-num">% delle mani</th>
                    <th scope="col" className="vdl-an-num">Copie cambiate</th>
                    <th scope="col" className="vdl-an-num">% cambiate</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.cards.map((card) => (
                    <tr key={card.cardId}>
                      <td>
                        <CardHover imageUrl={card.imageUrl}>{card.name}</CardHover>
                        <span className="vdl-an-code vdl-mono">{card.cardNumber}</span>
                      </td>
                      <td className="vdl-an-num vdl-mono">{card.hands}</td>
                      <td className="vdl-an-num vdl-mono">{formatPercent(card.handsPercent)}</td>
                      <td className="vdl-an-num vdl-mono">{card.returned}</td>
                      <td className="vdl-an-num vdl-mono">{formatPercent(card.returnedPercent)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        </>
      )}
    </section>
  );
}