import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ITEMS_PAGE_SIZE,
  getRun,
  getRunItems,
  getRunSets,
  type StoredItemStatus,
} from "@/lib/catalog/queries";
import { requireAdmin } from "@/lib/session";
import ApplyForm from "../apply-form";
import CancelRunForm from "../cancel-run-form";
import { ITEM_STATUSES, ITEM_STATUS_LABELS, SOURCE_LABELS, describeScope, formatDuration } from "../labels";
import LocalTime from "../local-time";
import Pager from "../pager";
import StatusBadge from "../status-badge";

export const instant = false;

function first(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

export default async function CardSyncRunPage({
  params,
  searchParams,
}: {
  params: Promise<{ run: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  const { run: runId } = await params;
  const query = await searchParams;

  const run = await getRun(admin.id, runId);
  if (!run) notFound();

  const requested = first(query.stato) as StoredItemStatus;
  const status: StoredItemStatus = ITEM_STATUSES.includes(requested) ? requested : "new";
  const page = Math.max(1, Number.parseInt(first(query.page), 10) || 1);

  const [sets, list] = await Promise.all([
    getRunSets(admin.id, run.id),
    getRunItems(admin.id, run.id, status, page),
  ]);

  const counts: Record<StoredItemStatus, number> = {
    new: run.newCount,
    existing: run.existingCount,
    invalid: run.invalidCount,
    review: run.reviewCount,
  };
  const pageCount = Math.max(1, Math.ceil(list.total / ITEMS_PAGE_SIZE));
  const hrefFor = (target: number, stato: StoredItemStatus = status) => {
    const search = new URLSearchParams({ stato });
    if (target > 1) search.set("page", String(target));
    return `/admin/card-sync/${run.id}?${search.toString()}`;
  };

  const excluded = run.invalidCount + run.reviewCount;
  const isOpen = run.status === "running" || run.status === "staged";

  return (
    <>
      <div className="vdl-head">
        <h1>Sincronizzazione</h1>
        <StatusBadge status={run.status} />
        <Link href="/admin/card-sync" className="vdl-quiet">
          Tutte le sincronizzazioni
        </Link>
      </div>

      <div className="vdl-sync">
        <section className="vdl-sync-section">
          <dl className="vdl-dl vdl-sync-dl">
            <dt>Sorgente</dt>
            <dd>
              {SOURCE_LABELS[run.source]}, {describeScope(run.source, run.scope)}
            </dd>
            <dt>Avviata da</dt>
            <dd>{run.requestedBy ?? "utente eliminato"}</dd>
            <dt>Inizio</dt>
            <dd>
              <LocalTime value={run.startedAt} />
            </dd>
            <dt>Fine</dt>
            <dd>
              {run.finishedAt ? (
                <>
                  <LocalTime value={run.finishedAt} /> ({formatDuration(run.startedAt, run.finishedAt)})
                </>
              ) : (
                "-"
              )}
            </dd>
          </dl>
        </section>

        <section className="vdl-sync-section">
          <div className="vdl-an-summary">
            <div className="vdl-an-stat">
              <span>Carte lette</span>
              <strong>{run.totalCount}</strong>
            </div>
            <div className="vdl-an-stat">
              <span>Nuove</span>
              <strong>{run.newCount}</strong>
            </div>
            <div className="vdl-an-stat">
              <span>Già presenti</span>
              <strong>{run.existingCount}</strong>
            </div>
            <div className="vdl-an-stat">
              <span>Non valide</span>
              <strong>{run.invalidCount}</strong>
            </div>
            <div className="vdl-an-stat">
              <span>Da verificare</span>
              <strong>{run.reviewCount}</strong>
            </div>
            {run.status === "applied" && (
              <div className="vdl-an-stat">
                <span>Inserite</span>
                <strong>{run.insertedCount}</strong>
              </div>
            )}
          </div>

          {run.status === "applied" && (
            <p className="vdl-sync-text">
              Applicata: {run.insertedCount} carte inserite, {run.existingCount} già presenti,{" "}
              {excluded} escluse. Le carte già presenti non sono state modificate.
            </p>
          )}
          {run.status === "no_changes" && (
            <p className="vdl-sync-text">
              Nessuna novità: tutte le carte valide lette sono già presenti nel catalogo. Il
              catalogo non è stato modificato.
            </p>
          )}
          {run.status === "cancelled" && (
            <p className="vdl-sync-text">Annullata: nessuna carta è stata inserita.</p>
          )}
          {run.status === "failed" && (
            <p className="vdl-feedback vdl-feedback-error" role="alert">
              Fallita: {run.errorMessage ?? "errore non specificato"}
            </p>
          )}
          {run.status === "running" && (
            <p className="vdl-sync-text">
              Lettura in corso. <Link href={`/admin/card-sync/${run.id}`}>Aggiorna</Link> la pagina
              per vedere l&apos;anteprima quando è pronta.
            </p>
          )}
        </section>

        {run.messages.length > 0 && (
          <section className="vdl-sync-section">
            <h2 className="vdl-section-title">Messaggi</h2>
            <ul className="vdl-sync-messages">
              {run.messages.map((message, index) => (
                <li key={index} className={`vdl-sync-msg vdl-sync-msg-${message.level}`}>
                  <span className="vdl-sync-msg-ctx">{message.context}</span>
                  {message.message}
                </li>
              ))}
            </ul>
          </section>
        )}

        {run.status === "staged" && (
          <section className="vdl-sync-section">
            <h2 className="vdl-section-title">Applicazione</h2>
            <p className="vdl-sync-text">
              Verranno inserite solo le {run.newCount} carte nuove. Le {run.existingCount} già
              presenti, le {run.invalidCount} non valide e le {run.reviewCount} da verificare non
              vengono toccate.
            </p>
            <ApplyForm runId={run.id} newCount={run.newCount} sets={sets} />
          </section>
        )}

        {isOpen && (
          <section className="vdl-sync-section">
            <CancelRunForm runId={run.id} />
          </section>
        )}

        {run.status !== "staged" && sets.length > 0 && (
          <section className="vdl-sync-section">
            <h2 className="vdl-section-title">Set</h2>
            <div className="vdl-sync-table-wrap">
              <table className="vdl-an-table">
                <thead>
                  <tr>
                    <th>Codice</th>
                    <th>Nome</th>
                    <th>Data di uscita</th>
                    <th>Catalogo</th>
                  </tr>
                </thead>
                <tbody>
                  {sets.map((set) => (
                    <tr key={set.code}>
                      <td className="vdl-mono">{set.code}</td>
                      <td>{set.name ?? "-"}</td>
                      <td>{set.releaseDate ?? "-"}</td>
                      <td>{set.existsInCatalog ? "già presente" : "nuovo"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section className="vdl-sync-section">
          <h2 className="vdl-section-title">Carte</h2>
          <nav className="vdl-sync-filters" aria-label="Stato delle carte">
            {ITEM_STATUSES.map((value) => (
              <Link
                key={value}
                href={hrefFor(1, value)}
                aria-current={value === status ? "page" : undefined}
              >
                {ITEM_STATUS_LABELS[value]}
                <span className="vdl-mono">{counts[value]}</span>
              </Link>
            ))}
          </nav>

          {list.items.length === 0 ? (
            <p className="vdl-empty">
              {counts[status] > 0
                ? "Il dettaglio di queste carte non è più disponibile: lo staging si conserva per 90 giorni."
                : "Nessuna carta in questo stato."}
            </p>
          ) : (
            <div className="vdl-sync-table-wrap">
              <table className="vdl-an-table">
                <thead>
                  <tr>
                    <th />
                    <th>Numero</th>
                    <th>Nome</th>
                    <th>Tipo</th>
                    <th>Nation</th>
                    <th>Grade</th>
                    <th>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {list.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div className="vdl-sync-thumb">
                          {item.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.imageUrl}
                              alt={item.name ?? ""}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                            />
                          ) : null}
                        </div>
                      </td>
                      <td className="vdl-mono">{item.cardNumber ?? "-"}</td>
                      <td>{item.name ?? "-"}</td>
                      <td>{item.type ?? "-"}</td>
                      <td>{item.nation ?? "-"}</td>
                      <td>{item.grade ?? "-"}</td>
                      <td>
                        {item.problems.length > 0 && (
                          <span className="vdl-sync-problems">{item.problems.join("; ")}</span>
                        )}
                        {item.overriddenFields.length > 0 && (
                          <span className="vdl-sync-override">
                            override: {item.overriddenFields.join(", ")}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {list.total > 0 && <Pager page={page} pageCount={pageCount} hrefFor={hrefFor} />}
        </section>
      </div>
    </>
  );
}