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
   - `005_matchup_lab.sql`: data e ora dei match (`played_at`, in UTC), archiviazione dei matchup, punti di forza e deboli, blocco persistente delle versioni (`deck_version.locked_at`)
   - `006_lock_hardening.sql`: una versione bloccata non può essere eliminata direttamente
   - `007_deck_modified_date.sql`: il blocco automatico di una versione non aggiorna la data di ultima modifica del deck
   - `008_remove_friend.sql`: funzione `remove_friend`, che elimina un'amicizia e revoca le condivisioni di deck tra i due utenti in entrambe le direzioni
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
- Confronto tra versioni: differenze di carte, Ride Deck, G Deck, grade e trigger, più la performance dei match delle due versioni (vedi sotto).
- Dettagli Deck (solo proprietario): nome, nation, archetipo, copertina, descrizione e blocco Condivisione per condividere il deck con un amico, scegliere il permesso e revocare l'accesso.

**Confronto delle performance tra versioni** (popover Versioni del builder, sezione Confronto)
- Tabella di riepilogo con le due versioni affiancate: match, vittorie e sconfitte, win rate match, dadi vinti e persi, win rate dadi, win rate da primo e da secondo, con la differenza in punti percentuali. Il win rate dei dadi resta separato da quello dei match.
- Tabella per archetipo avversario (matchup) con le due versioni a confronto e il numero di match accanto a ogni percentuale; colori come nella Matrice.
- Ogni versione usa solo i propri match, mai aggregati con quelli di altre versioni. Soglia di 5 match verificata separatamente per ciascuna versione (e per ciascun matchup nella tabella per archetipo): sotto soglia compare "Dati insufficienti" e la differenza non viene calcolata. Le righe da primo e da secondo mostrano il conteggio (es. `60% (3/5)`) e non hanno una soglia propria.
- Visibile solo al proprietario del deck: gli altri utenti vedono un messaggio informativo, perché match e matchup non sono condivisi.

**Deck Analytics** (`/analytics` e tab Analytics nel builder)
- Grafici (Recharts) per grade, trigger, tipo di carta e Unit/Order, più totale Main Deck, Ride Deck, trigger e Perfect Guard.
- Nel builder i numeri cambiano subito con la composizione a schermo, anche non salvata.
- Sezione "Test Hand salvati": mani tenute e cambiate, carte cambiate per mano, almeno un Grade 1, 2 o 3 nella mano iniziale, e tabella per carta con popup dell'immagine al passaggio del cursore sul nome.

**Test Hand** (`/test-hand`)
- Selettore di deck e versione; mescolata Fisher-Yates con `crypto.getRandomValues` del Main Deck da 50 carte; il Ride Deck resta separato.
- Mano iniziale da 5 carte con immagini e nomi; mulligan di Vanguard; pescate manuali con contatore delle carte rimaste; Reset.
- Pulsante "Salva Test Hand": scrive una simulazione manuale con la sequenza delle pescate e controlla lato server che sia coerente con il Main Deck della versione.

**Matchups** (`/matchups`, selettore di deck, solo i deck di cui si è proprietari)
- **Matrice**: win rate per archetipo con indicatore a colori (grigio sotto 5 match, rosso sotto 45%, giallo da 45% a 54,99%, verde da 55%) e numero di match sempre accanto alla percentuale; win rate del dado separato da quello del match; filtro per versione (default tutte); ordinamento per win rate più alto o più basso, più giocati, match più recente; opzione "Mostra archiviati".
- **Matchup**: elenco e scheda con le statistiche storiche (match, vittorie e sconfitte, win rate e loss rate, dado, per primo e per secondo, ultimi risultati), panoramica, strategia (generale, carte importanti, mano iniziale, per primo e per secondo), punti di forza e deboli, note (generali, osservazioni personali, idee da testare, modifiche per le prossime versioni). Archiviazione e ripristino; un matchup con match associati non si elimina.
- **Match**: registrazione, modifica ed eliminazione (con conferma) di match BO1 con data e ora, versione, matchup, dado, turno, risultato, avversario ed evento; il matchup si può creare dal form inserendo solo il nome. Più note per match, modificabili ed eliminabili. Un avviso informativo compare se la versione scelta non ha ancora match e verrà bloccata.
- **Andamento**: win rate cumulativo per l'intero deck o per un matchup, con periodo Tutto, Ultimi 30 giorni, Ultimi 90 giorni o Ultimi 20 match, e indicatori di vittorie, sconfitte e match considerati.

**Dashboard** (`/dashboard`)
- Barra riassuntiva con numero di deck, match registrati, win rate, vittorie e sconfitte, calcolati dai dati reali dei propri deck.
- Grafico del win rate cumulativo su tutti i match di tutti i deck, con periodo Tutto, Ultimi 30 giorni, Ultimi 90 giorni o Ultimi 20 match e indicatori di vittorie, sconfitte e match considerati.
- Deck più giocato (più match totali) e deck migliore (win rate più alto tra i deck con almeno 5 match).
- Ultimi 8 match e ultimi 5 deck modificati.
- Accessi rapidi: creazione di un nuovo deck e Test Hand.

**Amici e Deck condivisi** (`/friends`)
- **Amici**: ricerca utenti per username o nome visualizzato (almeno 3 caratteri, escluso l'utente corrente) con lo stato del rapporto (già amici, richiesta inviata, richiesta ricevuta con accetta e rifiuta, nessun rapporto con "Invia richiesta"); elenco delle richieste ricevute; elenco degli amici con rimozione in due passaggi.
- **Condivisi da me**: form per condividere un deck con un amico in sola lettura o con permesso di modifica; elenco per deck con cambio di permesso e revoca dell'accesso.
- **Ricevuti**: deck condivisi da altri utenti, con proprietario, permesso e versione attiva, con link al builder.
- Con permesso di modifica un amico salva le sue modifiche come nuova versione del deck; con sola lettura il builder non mostra i controlli di modifica.
- Tutte le azioni sono validate anche lato server (proprietà del deck, amicizia accettata) oltre alla RLS.

### Da fare

1. **Impostazioni** e gestione del profilo.
2. **Statistiche avanzate** e miglioramenti di import/export: da definire; l'import delle carte è oggi riservato all'amministratore via SQL.
3. **Test Hand salvati**: non esiste un elenco delle singole mani né un modo per eliminarle dall'interfaccia. Un salvataggio accidentale blocca la versione nel builder. Da decidere se serve.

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
- Blocco delle versioni: al primo match registrato il database imposta `deck_version.locked_at`. Il valore non si può più modificare né azzerare (trigger sul database), nemmeno eliminando poi i match, e una versione bloccata non si può eliminare direttamente. Con simulazioni salvate la versione resta bloccata finché esistono. Per modificare una versione bloccata si crea una nuova versione.
- La data e l'ora del match (`played_at`) sono salvate in UTC e mostrate nel fuso orario del browser.
- I matchup archiviati spariscono dall'elenco ordinario e dal form dei match, restano consultabili dalla matrice con "Mostra archiviati" senza essere riattivati; lo storico e le statistiche non cambiano. Un matchup con match associati non si elimina.
- Le note dei match vivono solo in `match_note`: la colonna `match.notes` non viene usata.
- Punti di forza e deboli di un matchup (`strengths`, `weaknesses`) sono campi separati da strategia e note.
- Il win rate cumulativo del grafico riparte da zero all'inizio del periodo selezionato e usa solo i match inclusi nel filtro.
- Nella Dashboard il win rate cumulativo segue l'ordine cronologico dei match; a parità di data e ora decide l'identificativo.
- La data di ultima modifica del deck (`deck.updated_at`) cambia solo con modifiche reali: carte, Ride Deck, G Deck, nome, descrizione, impostazioni, nuova versione, cambio della versione attiva e preferiti. Registrare un match, salvare un Test Hand o il blocco automatico di una versione non la modificano.
- Per ora non esistono funzioni legate a eventi o tornei.
- Amicizie: il rifiuto di una richiesta elimina la riga, quindi il richiedente può inviarne una nuova in futuro. Non si possono inviare richieste duplicate né una nuova richiesta se ne esiste già una pendente nella direzione opposta.
- Rimuovendo un amico, tutte le condivisioni di deck tra i due utenti vengono revocate, in entrambe le direzioni e indipendentemente da chi sia il proprietario (funzione `remove_friend`, migrazione 008).
- Condividere di nuovo un deck con lo stesso amico ne aggiorna il permesso. Solo il proprietario può condividere, cambiare il permesso e revocare l'accesso.
- Il confronto delle performance tra versioni è visibile solo al proprietario del deck; gli altri utenti vedono un messaggio informativo.