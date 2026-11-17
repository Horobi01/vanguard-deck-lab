"use client";

import {
  useActionState,
  useEffect,
  useMemo,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import {
  archiveMatchupAction,
  createMatchupAction,
  deleteMatchupAction,
  updateMatchupAction,
  type MatchupActionState,
} from "./actions";
import {
  formatRate,
  matrixTone,
  recentResults,
  summarize,
  type MatchRecord,
} from "@/lib/matchup-stats";
import { Rate, RecentChips, TONE_LABELS, ToneDot } from "./stat-parts";
import { DIFFICULTY_LABELS, type Difficulty, type MatchupRow } from "./types";

const INITIAL: MatchupActionState = {};

function TextField({
  name,
  label,
  value,
}: {
  name: string;
  label: string;
  value: string | null | undefined;
}) {
  const id = `mu-${name}`;
  return (
    <div className="vdl-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={name}
        className="vdl-input"
        defaultValue={value ?? ""}
        maxLength={120}
      />
    </div>
  );
}

function AreaField({
  name,
  label,
  value,
}: {
  name: string;
  label: string;
  value: string | null | undefined;
}) {
  const id = `mu-${name}`;
  return (
    <div className="vdl-field">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        name={name}
        className="vdl-input vdl-textarea"
        defaultValue={value ?? ""}
        rows={3}
        maxLength={4000}
      />
    </div>
  );
}

function StatBlock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="vdl-mu-stat">
      <span>{label}</span>
      <div>{children}</div>
    </div>
  );
}

function MatchupDetail({
  deckId,
  matchup,
  matches,
  nations,
  onSelect,
}: {
  deckId: string;
  matchup: MatchupRow | null;
  matches: MatchRecord[];
  nations: string[];
  onSelect: (id: string | null) => void;
}) {
  const action = matchup
    ? updateMatchupAction.bind(null, deckId, matchup.id)
    : createMatchupAction.bind(null, deckId);
  const [state, formAction, saving] = useActionState(action, INITIAL);
  const [busy, startBusy] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [feedback, setFeedback] = useState("");

  // Dopo la creazione si passa alla scheda del nuovo matchup.
  useEffect(() => {
    if (!matchup && state.matchupId) onSelect(state.matchupId);
  }, [matchup, onSelect, state.matchupId]);

  const own = useMemo(
    () => (matchup ? matches.filter((match) => match.matchupId === matchup.id) : []),
    [matches, matchup]
  );
  const summary = useMemo(() => summarize(own), [own]);
  const recent = useMemo(() => recentResults(own, 10), [own]);
  const tone = matrixTone(summary);

  function archive(next: boolean) {
    if (!matchup) return;
    startBusy(async () => {
      const result = await archiveMatchupAction(deckId, matchup.id, next);
      setFeedback(result.error ?? "");
    });
  }

  function remove() {
    if (!matchup) return;
    startBusy(async () => {
      const result = await deleteMatchupAction(deckId, matchup.id);
      if (result.error) {
        setFeedback(result.error);
        setConfirmDelete(false);
      } else {
        onSelect(null);
      }
    });
  }

  return (
    <div className="vdl-mu-detail">
      <header className="vdl-mu-detail-head">
        <h2>{matchup ? matchup.archetypeName : "Nuovo matchup"}</h2>
        {matchup?.archivedAt && <span className="vdl-mu-badge">Archiviato</span>}
      </header>

      {matchup && (
        <div className="vdl-mu-stats" aria-label="Statistiche storiche">
          <StatBlock label="Match">
            <strong className="vdl-mono">{summary.total}</strong>
          </StatBlock>
          <StatBlock label="Vittorie · Sconfitte">
            <strong className="vdl-mono">
              {summary.wins} · {summary.losses}
            </strong>
          </StatBlock>
          <StatBlock label="Win rate match">
            <span className="vdl-mu-rate" title={TONE_LABELS[tone]}>
              <ToneDot tone={tone} />
              {summary.total === 0 ? (
                <span className="vdl-mu-muted">— · 0 match</span>
              ) : (
                <Rate wins={summary.wins} total={summary.total} label />
              )}
            </span>
          </StatBlock>
          <StatBlock label="Loss rate">
            <span className="vdl-mono">{formatRate(summary.lossRate)}</span>
          </StatBlock>
          <StatBlock label="Dado vinto · perso">
            <span className="vdl-mono">
              {summary.diceWins} · {summary.diceLosses}
            </span>
          </StatBlock>
          <StatBlock label="Win rate dado">
            <Rate wins={summary.diceWins} total={summary.total} />
          </StatBlock>
          <StatBlock label="Win rate per primo">
            <Rate wins={summary.first.wins} total={summary.first.total} />
          </StatBlock>
          <StatBlock label="Win rate per secondo">
            <Rate wins={summary.second.wins} total={summary.second.total} />
          </StatBlock>
          <StatBlock label="Ultimi risultati">
            <RecentChips results={recent} />
          </StatBlock>
        </div>
      )}

      <form action={formAction} className="vdl-mu-form">
        <section>
          <h3>Panoramica</h3>
          <div className="vdl-mu-grid">
            <div className="vdl-field">
              <label htmlFor="mu-archetypeName">Archetipo avversario</label>
              <input
                id="mu-archetypeName"
                name="archetypeName"
                className="vdl-input"
                defaultValue={matchup?.archetypeName ?? ""}
                maxLength={120}
                required
              />
            </div>
            <TextField
              name="representativeVanguard"
              label="Vanguard rappresentativo"
              value={matchup?.representativeVanguard}
            />
            <div className="vdl-field">
              <label htmlFor="mu-opponentNation">Nation avversaria</label>
              <select
                id="mu-opponentNation"
                name="opponentNation"
                className="vdl-input"
                defaultValue={matchup?.opponentNation ?? ""}
              >
                <option value="">Non indicata</option>
                {nations.map((nation) => (
                  <option key={nation} value={nation}>
                    {nation}
                  </option>
                ))}
              </select>
            </div>
            <div className="vdl-field">
              <label htmlFor="mu-difficulty">Difficoltà</label>
              <select
                id="mu-difficulty"
                name="difficulty"
                className="vdl-input"
                defaultValue={matchup?.difficulty ?? ""}
              >
                <option value="">Non definita</option>
                {(Object.keys(DIFFICULTY_LABELS) as Difficulty[]).map((key) => (
                  <option key={key} value={key}>
                    {DIFFICULTY_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        <section>
          <h3>Strategia</h3>
          <div className="vdl-mu-grid">
            <AreaField name="generalStrategy" label="Strategia generale" value={matchup?.generalStrategy} />
            <AreaField name="importantCards" label="Carte importanti dell'avversario" value={matchup?.importantCards} />
            <AreaField name="openingHandPriorities" label="Carte da privilegiare nella mano iniziale" value={matchup?.openingHandPriorities} />
            <AreaField name="strategyGoingFirst" label="Strategia se giochi per primo" value={matchup?.strategyGoingFirst} />
            <AreaField name="strategyGoingSecond" label="Strategia se giochi per secondo" value={matchup?.strategyGoingSecond} />
          </div>
        </section>

        <section>
          <h3>Punti di forza e deboli</h3>
          <div className="vdl-mu-grid">
            <AreaField name="strengths" label="Punti di forza" value={matchup?.strengths} />
            <AreaField name="weaknesses" label="Punti deboli" value={matchup?.weaknesses} />
          </div>
        </section>

        <section>
          <h3>Note</h3>
          <div className="vdl-mu-grid">
            <AreaField name="generalNotes" label="Note generali" value={matchup?.generalNotes} />
            <AreaField name="personalObservations" label="Osservazioni personali" value={matchup?.personalObservations} />
            <AreaField name="testingIdeas" label="Idee da testare" value={matchup?.testingIdeas} />
            <AreaField name="futureVersionChanges" label="Modifiche da provare nelle prossime versioni" value={matchup?.futureVersionChanges} />
          </div>
        </section>

        {state.error && <p className="vdl-feedback vdl-feedback-error">{state.error}</p>}
        {state.success && matchup && (
          <p className="vdl-feedback vdl-feedback-success">{state.success}</p>
        )}
        <div className="vdl-mu-actions">
          <button type="submit" className="vdl-btn" disabled={saving}>
            {saving ? "Salvataggio..." : matchup ? "Salva matchup" : "Crea matchup"}
          </button>
          {!matchup && (
            <button type="button" className="vdl-quiet-button" onClick={() => onSelect(null)}>
              Annulla
            </button>
          )}
        </div>
      </form>

      {matchup && (
        <section className="vdl-mu-danger">
          <h3>Gestione</h3>
          <div className="vdl-mu-actions">
            {matchup.archivedAt ? (
              <button
                type="button"
                className="vdl-quiet-button"
                onClick={() => archive(false)}
                disabled={busy}
              >
                Ripristina
              </button>
            ) : (
              <button
                type="button"
                className="vdl-quiet-button"
                onClick={() => archive(true)}
                disabled={busy}
              >
                Archivia
              </button>
            )}
            {confirmDelete ? (
              <>
                <button
                  type="button"
                  className="vdl-quiet-button vdl-mu-danger-btn"
                  onClick={remove}
                  disabled={busy}
                >
                  Conferma eliminazione
                </button>
                <button
                  type="button"
                  className="vdl-quiet-button"
                  onClick={() => setConfirmDelete(false)}
                  disabled={busy}
                >
                  Annulla
                </button>
              </>
            ) : (
              <button
                type="button"
                className="vdl-quiet-button"
                onClick={() => setConfirmDelete(true)}
                disabled={busy || own.length > 0}
              >
                Elimina
              </button>
            )}
          </div>
          {own.length > 0 && (
            <p className="vdl-count">
              Non eliminabile: ha {own.length} {own.length === 1 ? "match associato" : "match associati"}.
              Puoi archiviarlo: sparisce da elenchi e form, ma lo storico resta invariato.
            </p>
          )}
          {feedback && <p className="vdl-feedback vdl-feedback-error">{feedback}</p>}
        </section>
      )}
    </div>
  );
}

export default function MatchupTab({
  deckId,
  matchups,
  matches,
  nations,
  selectedId,
  onSelect,
}: {
  deckId: string;
  matchups: MatchupRow[];
  matches: MatchRecord[];
  nations: string[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const isNew = selectedId === "new";
  // Gli archiviati non compaiono nell'elenco, salvo quello aperto dalla matrice.
  const visible = matchups.filter((matchup) => !matchup.archivedAt || matchup.id === selectedId);
  const selected = isNew
    ? null
    : (matchups.find((matchup) => matchup.id === selectedId) ?? visible[0] ?? null);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const match of matches) map.set(match.matchupId, (map.get(match.matchupId) ?? 0) + 1);
    return map;
  }, [matches]);

  return (
    <div className="vdl-mu-split">
      <aside className="vdl-mu-list" aria-label="Elenco matchup">
        <button type="button" className="vdl-btn" onClick={() => onSelect("new")}>
          Nuovo matchup
        </button>
        {visible.length === 0 ? (
          <p className="vdl-count">Nessun matchup per questo deck.</p>
        ) : (
          <ul>
            {visible.map((matchup) => {
              const total = counts.get(matchup.id) ?? 0;
              return (
                <li key={matchup.id}>
                  <button
                    type="button"
                    className={`vdl-mu-list-item${selected?.id === matchup.id ? " is-current" : ""}`}
                    aria-current={selected?.id === matchup.id ? "true" : undefined}
                    onClick={() => onSelect(matchup.id)}
                  >
                    <span className="vdl-mu-list-name">{matchup.archetypeName}</span>
                    <span className="vdl-mu-list-meta">
                      {[
                        matchup.opponentNation,
                        matchup.difficulty ? DIFFICULTY_LABELS[matchup.difficulty] : null,
                        `${total} match`,
                        matchup.archivedAt ? "archiviato" : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </aside>

      <section className="vdl-mu-main">
        {isNew || selected ? (
          <MatchupDetail
            key={selected?.id ?? "new"}
            deckId={deckId}
            matchup={selected}
            matches={matches}
            nations={nations}
            onSelect={onSelect}
          />
        ) : (
          <p className="vdl-empty">Crea il primo matchup per iniziare.</p>
        )}
      </section>
    </div>
  );
}