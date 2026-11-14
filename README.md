# Vanguard Deck Lab

Applicazione web per giocatori competitivi di **Cardfight!! Vanguard (D Standard)**: costruzione dei deck, analisi, simulazione della mano iniziale e, in futuro, tracciamento dei match e dei matchup. L'interfaccia è interamente in italiano, con la terminologia inglese standard del gioco (Deck, Ride Deck, Main Deck, Trigger, Mulligan, Matchup).

## Stack

- Next.js 16 (App Router, server actions) e React 19, TypeScript
- PostgreSQL 13 o superiore (schema in SQL puro, testato su 16)
- Autenticazione con Better Auth (email e password, plugin admin)
- Tailwind CSS 4 e CSS dedicato (classi `vdl-*`)
- Recharts per i grafici

## Sicurezza e accesso ai dati

- L'app si collega al database con il ruolo `vdl_app`, che non è proprietario delle tabelle e non ha `BYPASSRLS`: le policy Row Level Security valgono sempre.
- Ogni transazione che tocca dati privati imposta l'utente con `set_config('app.user_id', ...)`, tramite `withUser(userId, fn)` in `db.ts`. Le tabelle delle carte si leggono senza utente con `withoutUser`.
- Le tabelle delle carte sono di sola lettura per l'app: le carte le importa solo l'amministratore direttamente da database.
- Le registrazioni pubbliche sono chiuse: gli utenti li crea l'amministratore dalla pagina `/admin`.
- I deck sono privati. Possono essere condivisi solo con amici accettati, in sola lettura o con permesso di modifica. I matchup, i match e le note dei match non vengono mai condivisi.

## Installazione

### 1. Database

1. Crea il database PostgreSQL ed esegui le migrazioni di Better Auth (tabelle `user`, `session`, `account`, `verification` e colonna `role` del plugin admin).
2. Esegui come proprietario del database, in quest'ordine:
   - `001_schema.sql`: tabelle, tipi, indici e trigger
   - `002_security.sql`: ruolo `vdl_app`, privilegi e Row Level Security
   - `003_import_cards.sql`: import di `cards.csv` con `psql`; in alternativa, per DBeaver o altri client grafici, `003a_staging_table.sql` seguito da `003b_import_cards_from_staging.sql`
   - `004_card_restrictions.sql`: restrizioni ufficiali delle carte
3. Imposta la password del ruolo applicativo: `alter role vdl_app password '...';`

L'import è ripetibile: le carte già presenti (stesso set e numero) vengono aggiornate, le nuove inserite.

### 2. Applicazione

```bash
npm install
npm run dev
```

Variabili d'ambiente principali:

- `DATABASE_URL`: connessione con il ruolo `vdl_app`
- `ADMIN_DATABASE_URL`: connessione con il ruolo proprietario, usata solo da `scripts/seed-admin.ts` per creare il primo amministratore
- le variabili richieste dalla configurazione di Better Auth

Script disponibili: `npm run dev`, `npm run build`, `npm run start`, `npm run lint`.

## Stato del progetto

### Completato

**Database e dati**
- Schema relazionale con le entità previste (profili, amicizie, carte, deck, versioni, carte del deck, matchup, match, note dei match, simulazioni, condivisioni) e vincoli che mantengono coerenti versione, deck e storico.
- Importate 13.314 carte da `cards.csv`, con tabelle separate per nation, race, set e rarity.
- Restrizioni ufficiali delle carte in tabelle configurabili (`card_restriction`, `card_restriction_member`).

**Accesso e layout**
- Login e pagina `/admin` per creare gli utenti.
- Layout con sidebar e menu a hamburger su mobile.
- Tema scuro con un solo colore di accento.

**Card Database** (`/cards`, pubblico)
- Ricerca per nome e codice, filtri per nation, grade, tipo, trigger, set e rarità, pagina di dettaglio con immagine.

**Deck Builder** (`/decks` e `/decks/[id]`)
- Main Deck, G Deck (fino a 16 carte) e Ride Deck con i cinque slot, compresi i Ride Deck speciali.
- Catalogo con scroll infinito e filtri, composizione con raggruppamento e quantità, pannello di verifica delle regole.
- Validazione Standard (valido, da completare, errore): 50 carte, Ride Deck, trigger totali e per tipo, copie per nome, nation e restrizioni ufficiali.
- Versionamento: nuova versione, versione attiva, note di revisione, confronto tra versioni. Una versione con match o simulazioni registrate non è più modificabile.

**Deck Analytics** (`/analytics` e tab Analytics nel builder)
- Grafici (Recharts) per grade, trigger, tipo di carta e Unit/Order, più totale Main Deck, Ride Deck, trigger e Perfect Guard.
- Nel builder i numeri cambiano subito con la composizione a schermo, anche non salvata.
- Sezione "Test Hand salvati": mani tenute e cambiate, carte cambiate per mano, almeno un Grade 1, 2 o 3 nella mano iniziale, e tabella per carta con popup dell'immagine al passaggio del cursore sul nome.

**Test Hand** (`/test-hand`)
- Selettore di deck e versione; mescolata Fisher-Yates con `crypto.getRandomValues` del Main Deck da 50 carte; il Ride Deck resta separato.
- Mano iniziale da 5 carte con immagini e nomi; mulligan di Vanguard; pescate manuali con contatore delle carte rimaste; Reset.
- Pulsante "Salva Test Hand": scrive una simulazione manuale con la sequenza delle pescate e controlla lato server che sia coerente con il Main Deck della versione.

### Da fare

1. **Matchup Lab** (Fase 3): database dei matchup per deck, registrazione dei match BO1 (dado e risultato separati), statistiche per matchup, Matchup Matrix con soglie sui campioni piccoli, note strategiche separate dai match.
2. **Amici e condivisione** (Fase 4): ricerca utenti, richieste di amicizia, condivisione dei deck con permesso di lettura o modifica e revoca. Lo schema e le policy RLS esistono già, manca l'interfaccia.
3. **Confronto versioni**: aggiungere le differenze di performance dei match, quando ci sono abbastanza dati.
4. **Dashboard**: oggi ha solo il layout. Vanno aggiunte le statistiche reali (deck, match, percentuale di vittorie, deck più giocato e migliore, ultimi match, deck modificati di recente, grafici nel tempo) e gli accessi rapidi a creazione deck e Test Hand. Dipende dai match.
5. **Impostazioni** e gestione del profilo.
6. **Statistiche avanzate** e miglioramenti di import/export: da definire; l'import delle carte è oggi riservato all'amministratore via SQL.
7. **Test Hand salvati**: non esiste un elenco delle singole mani né un modo per eliminarle dall'interfaccia. Un salvataggio accidentale blocca la versione nel builder. Da decidere se serve.

## Scelte di progetto

- Nessun utente può creare, aggiungere o importare carte dalla piattaforma.
- Nei filtri e nei conteggi i trigger sono uniti per tipo: Critical Trigger conta come Critical, e così per Draw, Front, Heal e Over.
- Nell'import, Dark Zone diventa Dark States e Star Gate diventa Brandt Gate. Una nation "-" o vuota significa carta senza nation.
- Le Perfect Guard si riconoscono dal testo dell'effetto (`[CONT]:Sentinel`) e si contano solo nel Main Deck.
- Mulligan di Vanguard: si pescano 5 carte, si scelgono quelle da cambiare e si mettono in fondo al mazzo, si pescano altrettante carte dall'alto, poi si mescola. Si può fare una sola volta; tenendo la mano il mazzo non viene mescolato.
- Le simulazioni batch e le relative statistiche previste dalla specifica non verranno implementate, e non c'è un mulligan automatico. Si salvano solo i Test Hand manuali.
- La sezione "Frequenza carte" è stata rimossa da Analytics.
- Il Test Hand richiede un Main Deck di esattamente 50 carte.
- Salvare un Test Hand blocca la versione, come per i match: per modificarla si crea una nuova versione.