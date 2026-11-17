"use client";

import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import {
  addMatchNoteAction,
  createMatchAction,
  deleteMatchAction,
  deleteMatchNoteAction,
  updateMatchAction,
  updateMatchNoteAction,
  type MatchActionState,
} from "./actions";
import type { MatchRecord } from "@/lib/matchup-stats";
import LocalTime, { toLocalInput } from "./local-time";
import type { MatchupRow, NoteRow, VersionRow } from "./types";

const NEW_MATCHUP = "__new__";
const PAGE_SIZE = 50;
const INITIAL: MatchActionState = {};

const OUTCOME_LABELS = { won: "Vinto", lost: "Perso" } as const;
const TURN_LABELS = { first: "Primo", second: "Secondo" } as const;

function Choice({
  name,
  legend,
  options,
  defaultValue,
}: {
  name: string;
  legend: string;
  options: [string, string][];
  defaultValue?: string;
}) {
  return (
    <fieldset className="vdl-mu-choice">
      <legend>{legend}</legend>
      <div className="vdl-mu-radios">
        {options.map(([value, label]) => (
          <label key={value}>
            <input
              type="radio"
              name={name}
              value={value}
              defaultChecked={defaultValue === value}
              required
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function NoteItem({ deckId, note }: { deckId: string; note: NoteRow }) {
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(note.body);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function save() {
    startTransition(async () => {
      const result = await updateMatchNoteAction(deckId, note.id, body);
      if (result.error) setError(result.error);
      else {
        setError("");
        setEditing(false);
      }
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await deleteMatchNoteAction(deckId, note.id);
      if (result.error) {
        setError(result.error);
        setConfirming(false);
      }
    });
  }

  return (
    <li className="vdl-mu-note">
      {editing ? (
        <>
          <textarea
            className="vdl-input vdl-textarea"
            rows={3}
            maxLength={4000}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            aria-label="Testo della nota"
          />
          <div className="vdl-mu-actions">
            <button type="button" className="vdl-btn" onClick={save} disabled={pending || !body.trim()}>
              Salva nota
            </button>
            <button
              type="button"
              className="vdl-quiet-button"
              onClick={() => {
                setBody(note.body);
                setEditing(false);
                setError("");
              }}
              disabled={pending}
            >
              Annulla
            </button>
          </div>
        </>
      ) : (
        <>
          <p>{note.body}</p>
          <div className="vdl-mu-actions">
            <span className="vdl-count">
              <LocalTime iso={note.createdAt} />
            </span>
            <button type="button" className="vdl-quiet-button" onClick={() => setEditing(true)}>
              Modifica
            </button>
            {confirming ? (
              <>
                <button
                  type="button"
                  className="vdl-quiet-button vdl-mu-danger-btn"
                  onClick={remove}
                  disabled={pending}
                >
                  Conferma eliminazione
                </button>
                <button
                  type="button"
                  className="vdl-quiet-button"
                  onClick={() => setConfirming(false)}
                  disabled={pending}
                >
                  Annulla
                </button>
              </>
            ) : (
              <button type="button" className="vdl-quiet-button" onClick={() => setConfirming(true)}>
                Elimina
              </button>
            )}
          </div>
        </>
      )}
      {error && <p className="vdl-feedback vdl-feedback-error">{error}</p>}
    </li>
  );
}

function MatchNotes({
  deckId,
  matchId,
  notes,
}: {
  deckId: string;
  matchId: string;
  notes: NoteRow[];
}) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function add() {
    startTransition(async () => {
      const result = await addMatchNoteAction(deckId, matchId, draft);
      if (result.error) setError(result.error);
      else {
        setError("");
        setDraft("");
      }
    });
  }

  return (
    <div className="vdl-mu-notes">
      <h3>Note del match</h3>
      {notes.length === 0 ? (
        <p className="vdl-count">Nessuna nota.</p>
      ) : (
        <ul>
          {notes.map((note) => (
            <NoteItem key={note.id} deckId={deckId} note={note} />
          ))}
        </ul>
      )}
      <div className="vdl-field">
        <label htmlFor={`note-${matchId}`}>Nuova nota</label>
        <textarea
          id={`note-${matchId}`}
          className="vdl-input vdl-textarea"
          rows={3}
          maxLength={4000}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
      </div>
      {error && <p className="vdl-feedback vdl-feedback-error">{error}</p>}
      <div className="vdl-mu-actions">
        <button
          type="button"
          className="vdl-quiet-button"
          onClick={add}
          disabled={pending || !draft.trim()}
        >
          Aggiungi nota
        </button>
      </div>
    </div>
  );
}

function MatchForm({
  deckId,
  versions,
  matchups,
  match,
  onDone,
  onCancel,
}: {
  deckId: string;
  versions: VersionRow[];
  matchups: MatchupRow[];
  match: MatchRecord | null;
  onDone: () => void;
  onCancel: () => void;
}) {
  const defaultVersion = versions.find((version) => version.isActive) ?? versions[0];
  const selectable = matchups.filter(
    (matchup) => !matchup.archivedAt || matchup.id === match?.matchupId
  );

  const [playedLocal, setPlayedLocal] = useState(() =>
    toLocalInput(match ? new Date(match.playedAt) : new Date())
  );
  const [versionId, setVersionId] = useState(match?.versionId ?? defaultVersion?.id ?? "");
  const [matchupId, setMatchupId] = useState(
    match?.matchupId ?? selectable[0]?.id ?? NEW_MATCHUP
  );

  const action = match
    ? updateMatchAction.bind(null, deckId, match.id)
    : createMatchAction.bind(null, deckId);
  const [state, formAction, pending] = useActionState(action, INITIAL);

  useEffect(() => {
    if (state.savedAt) onDone();
  }, [state.savedAt, onDone]);

  // L'ora scelta è locale: al server arriva come ISO in UTC.
  const played = new Date(playedLocal);
  const playedIso = Number.isNaN(played.getTime()) ? "" : played.toISOString();

  const selectedVersion = versions.find((version) => version.id === versionId);
  const willLock =
    selectedVersion !== undefined &&
    !selectedVersion.locked &&
    match?.versionId !== versionId;

  return (
    <form action={formAction} className="vdl-mu-form">
      <input type="hidden" name="playedAt" value={playedIso} />
      <div className="vdl-mu-grid">
        <div className="vdl-field">
          <label htmlFor="mf-played">Data e ora</label>
          <input
            id="mf-played"
            type="datetime-local"
            className="vdl-input"
            value={playedLocal}
            onChange={(event) => setPlayedLocal(event.target.value)}
            required
          />
        </div>
        <div className="vdl-field">
          <label htmlFor="mf-version">Versione del Deck</label>
          <select
            id="mf-version"
            name="versionId"
            className="vdl-input"
            value={versionId}
            onChange={(event) => setVersionId(event.target.value)}
            required
          >
            {versions.map((version) => (
              <option key={version.id} value={version.id}>
                v{version.versionNumber}
                {version.isActive ? " · attiva" : ""}
                {version.locked ? " · bloccata" : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="vdl-field">
          <label htmlFor="mf-matchup">Matchup</label>
          <select
            id="mf-matchup"
            name="matchupId"
            className="vdl-input"
            value={matchupId}
            onChange={(event) => setMatchupId(event.target.value)}
            required
          >
            {selectable.map((matchup) => (
              <option key={matchup.id} value={matchup.id}>
                {matchup.archetypeName}
                {matchup.archivedAt ? " (archiviato)" : ""}
              </option>
            ))}
            <option value={NEW_MATCHUP}>+ Nuovo matchup…</option>
          </select>
        </div>
        {matchupId === NEW_MATCHUP && (
          <div className="vdl-field">
            <label htmlFor="mf-new">Nome del nuovo matchup</label>
            <input
              id="mf-new"
              name="newMatchupName"
              className="vdl-input"
              maxLength={120}
              required
            />
          </div>
        )}
      </div>

      {willLock && (
        <p className="vdl-lock-notice">
          Questa versione non ha ancora match: registrandone uno verrà bloccata e non sarà più
          modificabile. Per cambiarla dovrai creare una nuova versione.
        </p>
      )}

      <div className="vdl-mu-grid">
        <Choice
          name="diceResult"
          legend="Dado"
          options={[["won", "Vinto"], ["lost", "Perso"]]}
          defaultValue={match?.diceResult}
        />
        <Choice
          name="turnOrder"
          legend="Turno"
          options={[["first", "Primo"], ["second", "Secondo"]]}
          defaultValue={match?.turnOrder}
        />
        <Choice
          name="result"
          legend="Risultato del match"
          options={[["won", "Vinto"], ["lost", "Perso"]]}
          defaultValue={match?.result}
        />
      </div>

      <div className="vdl-mu-grid">
        <div className="vdl-field">
          <label htmlFor="mf-opponent">Avversario (facoltativo)</label>
          <input
            id="mf-opponent"
            name="opponentName"
            className="vdl-input"
            defaultValue={match?.opponentName ?? ""}
            maxLength={100}
          />
        </div>
        <div className="vdl-field">
          <label htmlFor="mf-event">Evento o sessione di test (facoltativo)</label>
          <input
            id="mf-event"
            name="eventName"
            className="vdl-input"
            defaultValue={match?.eventName ?? ""}
            maxLength={120}
          />
        </div>
      </div>

      {!match && (
        <div className="vdl-field">
          <label htmlFor="mf-note">Nota (facoltativa)</label>
          <textarea
            id="mf-note"
            name="note"
            className="vdl-input vdl-textarea"
            rows={3}
            maxLength={4000}
          />
        </div>
      )}

      <p className="vdl-count">Formato BO1: un match è una singola partita.</p>
      {state.error && <p className="vdl-feedback vdl-feedback-error">{state.error}</p>}
      <div className="vdl-mu-actions">
        <button type="submit" className="vdl-btn" disabled={pending}>
          {pending ? "Salvataggio..." : match ? "Salva match" : "Registra match"}
        </button>
        <button type="button" className="vdl-quiet-button" onClick={onCancel}>
          {match ? "Chiudi" : "Annulla"}
        </button>
      </div>
    </form>
  );
}

function MatchRows({
  deckId,
  match,
  matchupName,
  versionNumber,
  notes,
  versions,
  matchups,
  editing,
  onToggle,
}: {
  deckId: string;
  match: MatchRecord;
  matchupName: string;
  versionNumber: number | undefined;
  notes: NoteRow[];
  versions: VersionRow[];
  matchups: MatchupRow[];
  editing: boolean;
  onToggle: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function remove() {
    startTransition(async () => {
      const result = await deleteMatchAction(deckId, match.id);
      if (result.error) {
        setError(result.error);
        setConfirming(false);
      }
    });
  }

  return (
    <>
      <tr>
        <td>
          <LocalTime iso={match.playedAt} />
        </td>
        <td>{matchupName}</td>
        <td className="vdl-mono">{versionNumber ? `v${versionNumber}` : "—"}</td>
        <td>{OUTCOME_LABELS[match.diceResult]}</td>
        <td>{TURN_LABELS[match.turnOrder]}</td>
        <td>
          <span className={`vdl-mu-result vdl-mu-result-${match.result}`}>
            {OUTCOME_LABELS[match.result]}
          </span>
        </td>
        <td>
          {[match.opponentName, match.eventName].filter(Boolean).join(" · ") || (
            <span className="vdl-mu-muted">—</span>
          )}
        </td>
        <td className="vdl-an-num vdl-mono">{notes.length}</td>
        <td className="vdl-mu-row-actions">
          <button type="button" className="vdl-quiet-button" onClick={onToggle}>
            {editing ? "Chiudi" : "Modifica"}
          </button>
          {confirming ? (
            <>
              <button
                type="button"
                className="vdl-quiet-button vdl-mu-danger-btn"
                onClick={remove}
                disabled={pending}
              >
                Conferma
              </button>
              <button
                type="button"
                className="vdl-quiet-button"
                onClick={() => setConfirming(false)}
                disabled={pending}
              >
                Annulla
              </button>
            </>
          ) : (
            <button type="button" className="vdl-quiet-button" onClick={() => setConfirming(true)}>
              Elimina
            </button>
          )}
          {error && <span className="vdl-feedback vdl-feedback-error">{error}</span>}
        </td>
      </tr>
      {editing && (
        <tr className="vdl-mu-editor-row">
          <td colSpan={9}>
            <div className="vdl-mu-editor">
              <MatchForm
                deckId={deckId}
                versions={versions}
                matchups={matchups}
                match={match}
                onDone={onToggle}
                onCancel={onToggle}
              />
              <MatchNotes deckId={deckId} matchId={match.id} notes={notes} />
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export default function MatchTab({
  deckId,
  versions,
  matchups,
  matches,
  notes,
}: {
  deckId: string;
  versions: VersionRow[];
  matchups: MatchupRow[];
  matches: MatchRecord[];
  notes: NoteRow[];
}) {
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [matchupFilter, setMatchupFilter] = useState("all");
  const [versionFilter, setVersionFilter] = useState("all");
  const [visible, setVisible] = useState(PAGE_SIZE);

  const matchupNames = useMemo(
    () => new Map(matchups.map((matchup) => [matchup.id, matchup.archetypeName])),
    [matchups]
  );
  const versionNumbers = useMemo(
    () => new Map(versions.map((version) => [version.id, version.versionNumber])),
    [versions]
  );
  const notesByMatch = useMemo(() => {
    const map = new Map<string, NoteRow[]>();
    for (const note of notes) {
      const list = map.get(note.matchId);
      if (list) list.push(note);
      else map.set(note.matchId, [note]);
    }
    return map;
  }, [notes]);

  const filtered = useMemo(
    () =>
      matches.filter(
        (match) =>
          (matchupFilter === "all" || match.matchupId === matchupFilter) &&
          (versionFilter === "all" || match.versionId === versionFilter)
      ),
    [matches, matchupFilter, versionFilter]
  );
  const shown = filtered.slice(0, visible);

  return (
    <div className="vdl-mu-section">
      <div className="vdl-mu-toolbar">
        <div className="vdl-field">
          <label htmlFor="match-matchup-filter">Matchup</label>
          <select
            id="match-matchup-filter"
            className="vdl-input"
            value={matchupFilter}
            onChange={(event) => {
              setMatchupFilter(event.target.value);
              setVisible(PAGE_SIZE);
            }}
          >
            <option value="all">Tutti i matchup</option>
            {matchups.map((matchup) => (
              <option key={matchup.id} value={matchup.id}>
                {matchup.archetypeName}
                {matchup.archivedAt ? " (archiviato)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="vdl-field">
          <label htmlFor="match-version-filter">Versione</label>
          <select
            id="match-version-filter"
            className="vdl-input"
            value={versionFilter}
            onChange={(event) => {
              setVersionFilter(event.target.value);
              setVisible(PAGE_SIZE);
            }}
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
        <span className="vdl-count">{filtered.length} match</span>
        <button
          type="button"
          className="vdl-btn vdl-mu-toolbar-end"
          onClick={() => setCreating((current) => !current)}
          disabled={versions.length === 0}
        >
          {creating ? "Chiudi il form" : "Registra match"}
        </button>
      </div>

      {versions.length === 0 && (
        <p className="vdl-lock-notice">
          Questo Deck non ha ancora una versione: creane una dal Deck Builder per registrare i match.
        </p>
      )}

      {creating && (
        <div className="vdl-mu-editor">
          <MatchForm
            deckId={deckId}
            versions={versions}
            matchups={matchups}
            match={null}
            onDone={() => setCreating(false)}
            onCancel={() => setCreating(false)}
          />
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="vdl-empty">Nessun match registrato per i filtri selezionati.</p>
      ) : (
        <div className="vdl-mu-table-wrap">
          <table className="vdl-an-table vdl-mu-table">
            <thead>
              <tr>
                <th scope="col">Data e ora</th>
                <th scope="col">Matchup</th>
                <th scope="col">Versione</th>
                <th scope="col">Dado</th>
                <th scope="col">Turno</th>
                <th scope="col">Risultato</th>
                <th scope="col">Avversario ed evento</th>
                <th scope="col" className="vdl-an-num">Note</th>
                <th scope="col"><span className="vdl-sr-only">Azioni</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((match) => (
                <MatchRows
                  key={match.id}
                  deckId={deckId}
                  match={match}
                  matchupName={matchupNames.get(match.matchupId) ?? "—"}
                  versionNumber={versionNumbers.get(match.versionId)}
                  notes={notesByMatch.get(match.id) ?? []}
                  versions={versions}
                  matchups={matchups}
                  editing={editingId === match.id}
                  onToggle={() =>
                    setEditingId((current) => (current === match.id ? null : match.id))
                  }
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length > shown.length && (
        <button
          type="button"
          className="vdl-quiet-button"
          onClick={() => setVisible((current) => current + PAGE_SIZE)}
        >
          Mostra altri {Math.min(PAGE_SIZE, filtered.length - shown.length)}
        </button>
      )}
    </div>
  );
}