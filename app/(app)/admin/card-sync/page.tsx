import Link from "next/link";
import { getActiveRun, listRuns } from "@/lib/catalog/queries";
import { requireAdmin } from "@/lib/session";
import CancelRunForm from "./cancel-run-form";
import { SOURCE_LABELS, describeScope, formatDuration } from "./labels";
import LocalTime from "./local-time";
import { StartApiSyncForm, StartFileSyncForm } from "./start-form";
import StatusBadge from "./status-badge";

export const instant = false;

export default async function CardSyncPage() {
  const admin = await requireAdmin();
  const [active, runs] = await Promise.all([getActiveRun(admin.id), listRuns(admin.id)]);

  return (
    <>
      <div className="vdl-head">
        <h1>Card Database Sync</h1>
        <Link href="/admin" className="vdl-quiet">
          Amministrazione
        </Link>
      </div>

      <div className="vdl-sync">
        {active ? (
          <section className="vdl-sync-section vdl-sync-active">
            <h2 className="vdl-section-title">Sincronizzazione attiva</h2>
            <p className="vdl-sync-text">
              {SOURCE_LABELS[active.source]}, {describeScope(active.source, active.scope)}.
              Avviata da {active.requestedBy ?? "un utente eliminato"} il{" "}
              <LocalTime value={active.startedAt} />. <StatusBadge status={active.status} />
            </p>
            <div className="vdl-sync-row">
              <Link href={`/admin/card-sync/${active.id}`} className="vdl-quiet-button">
                {active.status === "staged" ? "Apri l'anteprima" : "Apri"}
              </Link>
              <CancelRunForm runId={active.id} />
            </div>
          </section>
        ) : (
          <section className="vdl-sync-section">
            <h2 className="vdl-section-title">Nuova sincronizzazione</h2>
            <p className="vdl-sync-text">
              Il catalogo viene aggiornato solo con carte nuove: quelle già presenti non vengono
              mai modificate. Prima di applicare vedrai un&apos;anteprima.
            </p>
            <div className="vdl-sync-starters">
              <StartApiSyncForm />
              <StartFileSyncForm />
            </div>
          </section>
        )}

        <section className="vdl-sync-section">
          <h2 className="vdl-section-title">Storico</h2>
          {runs.length === 0 ? (
            <p className="vdl-empty">Nessuna sincronizzazione eseguita.</p>
          ) : (
            <div className="vdl-sync-table-wrap">
              <table className="vdl-an-table">
                <thead>
                  <tr>
                    <th>Avvio</th>
                    <th>Sorgente</th>
                    <th>Ambito</th>
                    <th>Stato</th>
                    <th className="vdl-an-num">Nuove</th>
                    <th className="vdl-an-num">Già presenti</th>
                    <th className="vdl-an-num">Non valide</th>
                    <th className="vdl-an-num">Da verificare</th>
                    <th className="vdl-an-num">Inserite</th>
                    <th>Durata</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {runs.map((run) => (
                    <tr key={run.id}>
                      <td>
                        <LocalTime value={run.startedAt} />
                        <span className="vdl-an-code">{run.requestedBy ?? "-"}</span>
                      </td>
                      <td>{SOURCE_LABELS[run.source]}</td>
                      <td>{describeScope(run.source, run.scope)}</td>
                      <td>
                        <StatusBadge status={run.status} />
                      </td>
                      <td className="vdl-an-num">{run.newCount}</td>
                      <td className="vdl-an-num">{run.existingCount}</td>
                      <td className="vdl-an-num">{run.invalidCount}</td>
                      <td className="vdl-an-num">{run.reviewCount}</td>
                      <td className="vdl-an-num">{run.insertedCount}</td>
                      <td>{formatDuration(run.startedAt, run.finishedAt)}</td>
                      <td>
                        <Link href={`/admin/card-sync/${run.id}`} className="vdl-quiet">
                          Apri
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}