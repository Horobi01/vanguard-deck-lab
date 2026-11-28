"use client";

import { useActionState, useState } from "react";
import type { SetRow } from "@/lib/catalog/queries";
import { applyRunAction, type SyncActionState } from "./actions";

export default function ApplyForm({
  runId,
  newCount,
  sets,
}: {
  runId: string;
  newCount: number;
  sets: SetRow[];
}) {
  const [state, formAction, pending] = useActionState(
    applyRunAction.bind(null, runId),
    {} as SyncActionState
  );
  const newSets = sets.filter((set) => !set.existsInCatalog);
  const existingSets = sets.filter((set) => set.existsInCatalog);

  const [values, setValues] = useState<Record<string, { name: string; date: string }>>(() =>
    Object.fromEntries(
      newSets.map((set) => [set.code, { name: set.name ?? "", date: set.releaseDate ?? "" }])
    )
  );
  const [accept, setAccept] = useState(false);

  const incomplete = newSets.filter(
    (set) => !values[set.code].name.trim() || !values[set.code].date
  );
  const blocked = incomplete.length > 0 && !accept;

  function update(code: string, field: "name" | "date", value: string) {
    setValues((current) => ({ ...current, [code]: { ...current[code], [field]: value } }));
  }

  return (
    <form action={formAction} className="vdl-sync-apply">
      {newSets.length > 0 && (
        <div className="vdl-sync-table-wrap">
          <table className="vdl-an-table">
            <thead>
              <tr>
                <th>Set nuovo</th>
                <th>Nome</th>
                <th>Data di uscita</th>
              </tr>
            </thead>
            <tbody>
              {newSets.map((set) => (
                <tr key={set.code}>
                  <td className="vdl-mono">{set.code}</td>
                  <td>
                    <input
                      name={`name::${set.code}`}
                      className="vdl-input"
                      value={values[set.code].name}
                      onChange={(event) => update(set.code, "name", event.target.value)}
                      aria-label={`Nome del set ${set.code}`}
                      autoComplete="off"
                    />
                  </td>
                  <td>
                    <input
                      name={`date::${set.code}`}
                      type="date"
                      className="vdl-input"
                      value={values[set.code].date}
                      onChange={(event) => update(set.code, "date", event.target.value)}
                      aria-label={`Data di uscita del set ${set.code}`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {existingSets.length > 0 && (
        <p className="vdl-sync-hint">
          Set già nel catalogo, non modificati: {existingSets.map((set) => set.code).join(", ")}.
        </p>
      )}

      {incomplete.length > 0 && (
        <label className="vdl-sync-check">
          <input
            type="checkbox"
            name="acceptIncomplete"
            checked={accept}
            onChange={(event) => setAccept(event.target.checked)}
          />
          <span>
            Applica comunque senza nome o data per: {incomplete.map((set) => set.code).join(", ")}.
            Il set verrà creato con i valori mancanti vuoti.
          </span>
        </label>
      )}

      <div className="vdl-sync-actions">
        <button type="submit" className="vdl-btn" disabled={pending || blocked}>
          {pending ? "Applicazione in corso..." : `Applica ${newCount} carte nuove`}
        </button>
      </div>
      {state.error && (
        <p className="vdl-feedback vdl-feedback-error" role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}