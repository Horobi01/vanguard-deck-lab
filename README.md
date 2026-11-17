# Vanguard Deck Lab

Applicazione web per giocatori competitivi di **Cardfight!! Vanguard (D Standard)**: costruzione dei deck, analisi, simulazione della mano iniziale e, in futuro, tracciamento dei match e dei matchup. L'interfaccia è interamente in italiano, con la terminologia inglese standard del gioco (Deck, Ride Deck, Main Deck, Trigger, Mulligan, Matchup).

## Stack

- Next.js 16 (App Router, server actions) e React 19, TypeScript
- PostgreSQL 13 o superiore (schema in SQL puro, testato su 16)
- Autenticazione con Better Auth (email e password, plugin admin)
- Tailwind CSS 4 e CSS dedicato (classi `vdl-*`)
- Recharts per i grafici

## Stato del progetto

### Completato

**Database e dati**
- Schema relazionale con le entità previste e vincoli che mantengono coerenti versione, deck e storico.
- Importate 13.314 carte con tabelle separate per nation, race, set e rarity.
- Restrizioni ufficiali delle carte in tabelle configurabili.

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

**Matchups** (`/matchups`, selettore di deck, solo i deck di cui si è proprietari)
- **Matrice**: win rate per archetipo con indicatore a colori (grigio sotto 5 match, rosso sotto 45%, giallo da 45% a 54,99%, verde da 55%) e numero di match sempre accanto alla percentuale; win rate del dado separato da quello del match; filtro per versione (default tutte); ordinamento per win rate più alto o più basso, più giocati, match più recente; opzione "Mostra archiviati".
- **Matchup**: elenco e scheda con le statistiche storiche (match, vittorie e sconfitte, win rate e loss rate, dado, per primo e per secondo, ultimi risultati), panoramica, strategia (generale, carte importanti, mano iniziale, per primo e per secondo), punti di forza e deboli, note (generali, osservazioni personali, idee da testare, modifiche per le prossime versioni). Archiviazione e ripristino; un matchup con match associati non si elimina.
- **Match**: registrazione, modifica ed eliminazione (con conferma) di match BO1 con data e ora, versione, matchup, dado, turno, risultato, avversario ed evento; il matchup si può creare dal form inserendo solo il nome. Più note per match, modificabili ed eliminabili. Un avviso informativo compare se la versione scelta non ha ancora match e verrà bloccata.
- **Andamento**: win rate cumulativo per l'intero deck o per un matchup, con periodo Tutto, Ultimi 30 giorni, Ultimi 90 giorni o Ultimi 20 match, e indicatori di vittorie, sconfitte e match considerati.

### Da fare

1. **Amici e condivisione** (Fase 4): ricerca utenti, richieste di amicizia, condivisione dei deck con permesso di lettura o modifica e revoca. Lo schema e le policy RLS esistono già, manca l'interfaccia.
2. **Confronto versioni**: aggiungere le differenze di performance dei match, ora che i match si registrano.
3. **Dashboard**: oggi ha solo il layout. Vanno aggiunte le statistiche reali (deck, match, percentuale di vittorie, deck più giocato e migliore, ultimi match, deck modificati di recente, grafici nel tempo) e gli accessi rapidi a creazione deck e Test Hand.
4. **Impostazioni** e gestione del profilo.
5. **Statistiche avanzate** e miglioramenti di import/export: da definire; l'import delle carte è oggi riservato all'amministratore via SQL.
6. **Test Hand salvati**: non esiste un elenco delle singole mani né un modo per eliminarle dall'interfaccia. Un salvataggio accidentale blocca la versione nel builder. Da decidere se serve.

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