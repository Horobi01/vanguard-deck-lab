# Vanguard Deck Lab

Vanguard Deck Lab è un'applicazione web dedicata alla gestione e all'analisi dei mazzi di **Cardfight!! Vanguard**, con particolare attenzione al formato **D Standard**.

Permette di creare e gestire i propri Deck, consultare il database delle carte, analizzare la composizione dei mazzi e simulare la mano iniziale attraverso il Test Hand.

Il progetto nasce con l'obiettivo di offrire uno strumento per preparare e studiare i propri mazzi, tenere traccia delle modifiche nel tempo e, nelle prossime fasi, analizzare i risultati dei match e i matchup contro gli altri Deck.

L'interfaccia è interamente in italiano. Per le meccaniche di gioco vengono mantenuti i termini inglesi comunemente utilizzati dalla community, come Deck, Main Deck, Ride Deck, Trigger, Mulligan e Matchup.

## Tecnologie

Il progetto utilizza le seguenti tecnologie:

- **Next.js 16** – App Router e Server Actions
- **React 19** e **TypeScript**
- **PostgreSQL 13+** – database relazionale, con schema SQL testato su PostgreSQL 16
- **Better Auth** – autenticazione tramite email e password, con plugin Admin
- **Tailwind CSS 4** – gestione degli stili, affiancato da CSS dedicato con classi `vdl-*`
- **Recharts** – realizzazione dei grafici e delle statistiche

## Database e sicurezza

L'accesso al database è gestito attraverso due ruoli distinti, con privilegi separati.

L'applicazione utilizza il ruolo PostgreSQL `vdl_app`, che non è proprietario delle tabelle e non dispone del privilegio `BYPASSRLS`. In questo modo le regole di Row Level Security vengono applicate anche alle query eseguite dall'applicazione.

Per accedere ai dati privati, ogni transazione imposta l'identificativo dell'utente corrente tramite `set_config('app.user_id', ...)`. Questa operazione è centralizzata in `withUser(userId, fn)`, definita in `db.ts`.

Le operazioni che riguardano esclusivamente il catalogo delle carte utilizzano invece `withoutUser`.

Le principali regole di accesso sono:

- Il database delle carte è consultabile da tutti gli utenti autenticati e non autenticati, ma non può essere modificato attraverso l'applicazione.
- L'importazione e l'aggiornamento delle carte vengono eseguiti esclusivamente dall'amministratore, direttamente sul database.
- La registrazione pubblica è disabilitata. Gli account vengono creati dall'amministratore attraverso la pagina `/admin`.
- Ogni utente può gestire esclusivamente i propri Deck.
- I Deck possono essere condivisi con gli amici dopo l'accettazione della richiesta di amicizia, assegnando un permesso di sola lettura oppure di modifica.
- Matchup, match e relative note rimangono sempre privati e non vengono condivisi.

Le regole RLS sono definite a livello di database, così da non affidare la protezione dei dati alle sole verifiche presenti nell'applicazione.

## Installazione

### 1. Preparazione del database

Creare un database PostgreSQL ed eseguire inizialmente le migrazioni di Better Auth, necessarie per creare le tabelle:

- `user`
- `session`
- `account`
- `verification`

Deve essere inoltre presente la colonna `role`, richiesta dal plugin Admin.

Successivamente, collegarsi al database con il ruolo proprietario ed eseguire gli script SQL nell'ordine indicato:

| Script | Descrizione |
|---|---|
| `001_schema.sql` | Creazione di tabelle, tipi, indici e trigger |
| `002_security.sql` | Creazione del ruolo `vdl_app`, assegnazione dei privilegi e configurazione delle policy RLS |
| `003_import_cards.sql` | Importazione delle carte da `cards.csv` tramite `psql` |
| `004_card_restrictions.sql` | Inserimento delle restrizioni ufficiali delle carte |

Per eseguire l'importazione delle carte attraverso un client grafico, ad esempio DBeaver, sono disponibili due script alternativi:

1. `003a_staging_table.sql` – crea la tabella temporanea di staging.
2. `003b_import_cards_from_staging.sql` – trasferisce i dati dalla tabella di staging al catalogo definitivo.

Una volta completata la configurazione, impostare la password del ruolo applicativo:

```sql
ALTER ROLE vdl_app PASSWORD 'password';
```

L'importazione delle carte può essere ripetuta senza duplicare i record: le carte già presenti, identificate dalla combinazione di set e numero, vengono aggiornate, mentre quelle nuove vengono inserite.

### 2. Avvio dell'applicazione

Installare le dipendenze:

```bash
npm install
```

Avviare l'ambiente di sviluppo:

```bash
npm run dev
```

Configurare le variabili d'ambiente necessarie:

| Variabile | Utilizzo |
|---|---|
| `DATABASE_URL` | Connessione al database tramite il ruolo `vdl_app` |
| `ADMIN_DATABASE_URL` | Connessione con il ruolo proprietario, utilizzata esclusivamente da `scripts/seed-admin.ts` per creare il primo amministratore |
| Variabili Better Auth | Configurazione dell'autenticazione e delle relative funzionalità |

Gli script disponibili sono:

```bash
npm run dev      # Avvio in sviluppo
npm run build    # Creazione della build
npm run start    # Avvio della versione compilata
npm run lint     # Controllo del codice
```

## Funzionalità implementate

### Database delle carte

Disponibile pubblicamente all'indirizzo `/cards`.

Il catalogo contiene attualmente **13.314 carte** importate dal file `cards.csv`, con informazioni organizzate anche attraverso tabelle separate per Nation, Race, Set e Rarity.

La pagina permette di cercare le carte per nome o codice e di applicare filtri per:

- Nation
- Grade
- Tipo di carta
- Trigger
- Set
- Rarity

Ogni carta dispone di una pagina di dettaglio con le relative informazioni e l'immagine.

Il catalogo è in sola lettura: gli utenti non possono inserire, modificare o importare carte.

### Deck Builder

Disponibile all'indirizzo `/decks` e nelle relative pagine `/decks/[id]`.

È la sezione principale dell'applicazione e permette di creare e gestire i propri Deck.

La composizione è suddivisa in:

- **Main Deck**
- **G Deck**, con un massimo di 16 carte
- **Ride Deck**, con i cinque slot previsti, compresi i Ride Deck speciali

Il catalogo delle carte è integrato direttamente nel builder, con filtri e caricamento progressivo tramite scroll infinito.

Durante la composizione, le carte vengono raggruppate per tipologia e quantità. Un pannello dedicato verifica la conformità del Deck alle regole del formato Standard.

I controlli comprendono:

- Numero totale di carte nel Main Deck (50).
- Composizione del Ride Deck.
- Numero complessivo di Trigger e quantità per tipologia.
- Numero massimo di copie per nome.
- Compatibilità delle Nation.
- Rispetto delle restrizioni ufficiali.

La validazione distingue tre stati: valido, da completare ed errore.

#### Versionamento dei Deck

Ogni Deck può avere più versioni, così da conservare le modifiche apportate nel tempo.

È possibile creare una nuova versione, impostare quella attiva, aggiungere note di revisione e confrontare la composizione di due versioni.

Una versione sulla quale è stato registrato almeno un match o un Test Hand salvato non può più essere modificata. Per continuare a lavorare sul Deck è necessario creare una nuova versione.

### Deck Analytics

Disponibile all'indirizzo `/analytics` e all'interno del Deck Builder.

La sezione raccoglie le statistiche sulla composizione dei Deck, con grafici dedicati a:

- Distribuzione per Grade.
- Distribuzione dei Trigger.
- Tipologie di carte.
- Rapporto tra Unit e Order.

Sono inoltre mostrati i principali conteggi del Deck: Main Deck, Ride Deck, Trigger e Perfect Guard.

Nel builder le statistiche vengono aggiornate immediatamente in base alla composizione visualizzata, anche quando le modifiche non sono ancora state salvate.

È presente anche la sezione **Test Hand salvati**, che raccoglie alcune statistiche relative alle simulazioni manuali registrate:

- Numero di mani mantenute e cambiate.
- Media delle carte cambiate per mano.
- Presenza di almeno un Grade 1, Grade 2 o Grade 3 nella mano iniziale.
- Statistiche per singola carta.

Nella tabella delle carte è possibile visualizzare l'immagine passando il cursore sul relativo nome.

### Test Hand

Disponibile all'indirizzo `/test-hand`.

Permette di simulare manualmente la mano iniziale di un Deck, utilizzando la composizione di una versione specifica.

Per avviare una simulazione è necessario selezionare un Deck e una versione con un Main Deck composto da esattamente 50 carte.

La simulazione prevede:

1. Mescolamento del Main Deck tramite algoritmo Fisher-Yates, utilizzando `crypto.getRandomValues`.
2. Pesca iniziale di cinque carte.
3. Possibilità di effettuare il Mulligan previsto da Vanguard.
4. Possibilità di eseguire pescate manuali successive.
5. Visualizzazione delle carte rimaste nel mazzo.
6. Reset della simulazione.

Il Ride Deck viene mantenuto separato e non partecipa al mescolamento del Main Deck.

Il Mulligan segue le regole del gioco: il giocatore sceglie le carte da cambiare, le rimette in fondo al mazzo e pesca altrettante carte dalla cima. Al termine, il mazzo viene mescolato nuovamente. L'operazione può essere effettuata una sola volta.

Se il giocatore decide di mantenere la mano iniziale, il mazzo non viene mescolato.

È disponibile il pulsante **Salva Test Hand**, che registra la simulazione nel database, compresa la sequenza delle pescate. Prima del salvataggio, il server verifica che le carte utilizzate siano effettivamente presenti nel Main Deck della versione selezionata.

Anche il salvataggio di un Test Hand blocca la versione del Deck, impedendone ulteriori modifiche.

## Funzionalità ancora da sviluppare

Le funzionalità seguenti fanno parte delle prossime fasi di sviluppo.

### 1. Matchup Lab

Il Matchup Lab sarà dedicato alla registrazione dei match e all'analisi dei risultati contro gli altri Deck.

Sono previste:

- Creazione e gestione dei matchup per singolo Deck.
- Registrazione dei match in formato BO1.
- Registrazione separata del risultato del lancio del dado e del risultato del match.
- Statistiche per singolo matchup.
- Matchup Matrix per confrontare le prestazioni dei Deck.
- Soglie e indicatori per segnalare quando il numero di partite registrate è troppo basso per ottenere statistiche attendibili.
- Note strategiche associate ai matchup, separate dallo storico dei match.

### 2. Amici e condivisione

Lo schema del database e le relative policy RLS sono già predisposti. Manca ancora la parte di interfaccia.

La funzionalità permetterà di:

- Cercare altri utenti.
- Inviare e accettare richieste di amicizia.
- Condividere i propri Deck con gli amici.
- Assegnare permessi di sola lettura o modifica.
- Revocare una condivisione esistente.

La condivisione riguarderà esclusivamente i Deck. Matchup, match e note personali resteranno privati.

### 3. Confronto delle versioni

Il confronto tra versioni è già disponibile per quanto riguarda la composizione delle carte.

In futuro verrà esteso ai risultati ottenuti nelle partite, così da poter valutare come le modifiche apportate a un Deck incidano sulle sue prestazioni.

Per evitare confronti poco significativi, le statistiche verranno mostrate tenendo conto del numero di match disponibili per ciascuna versione.

### 4. Dashboard

La Dashboard è attualmente limitata al layout e alla struttura di navigazione.

Una volta implementato il Matchup Lab, verranno aggiunte le statistiche generali dell'account:

- Numero di Deck creati.
- Match registrati.
- Percentuale di vittorie.
- Deck più utilizzato.
- Deck con i risultati migliori.
- Ultimi match giocati.
- Deck modificati di recente.
- Andamento dei risultati nel tempo.

Saranno inoltre disponibili collegamenti rapidi alla creazione di un nuovo Deck e al Test Hand.

### 5. Impostazioni e profilo

È prevista una sezione dedicata alla gestione del proprio account e delle informazioni personali.

### 6. Statistiche avanzate e import/export

Ulteriori statistiche e funzionalità di esportazione verranno valutate durante lo sviluppo.

Al momento l'importazione delle carte è riservata all'amministratore e viene effettuata direttamente sul database tramite gli script SQL.

### 7. Gestione dei Test Hand salvati

Attualmente è possibile salvare un Test Hand, ma non esiste ancora una pagina dedicata alla consultazione delle singole simulazioni né un'interfaccia per eliminarle.

Questo aspetto dovrà essere valutato, soprattutto perché un salvataggio accidentale rende non più modificabile la versione del Deck interessata.

## Regole e decisioni di progetto

Questa sezione raccoglie alcune scelte che definiscono il funzionamento dell'applicazione e che è importante mantenere durante lo sviluppo.

### Catalogo delle carte

- Gli utenti non possono creare, modificare o importare carte.
- Il catalogo viene aggiornato esclusivamente dall'amministratore tramite accesso diretto al database.
- Le carte appartenenti alle Nation `Dark Zone` e `Star Gate` vengono normalizzate rispettivamente in `Dark States` e `Brandt Gate`.
- Una Nation indicata con `-` o lasciata vuota identifica una carta senza Nation.

### Trigger e conteggi

Nei filtri e nelle statistiche, i Trigger vengono raggruppati per tipologia, indipendentemente dalla denominazione completa della carta.

Ad esempio, tutte le varianti di Critical Trigger vengono conteggiate come Critical, così come Draw, Front, Heal e Over.

Le Perfect Guard vengono riconosciute attraverso la presenza del testo `[CONT]:Sentinel` nell'effetto della carta. Il conteggio considera esclusivamente quelle presenti nel Main Deck.

### Mulligan e Test Hand

Il Test Hand è una simulazione manuale: non sono previste simulazioni batch né statistiche generate automaticamente su grandi quantità di mani.

Il Mulligan segue le regole ufficiali di Vanguard:

- La mano iniziale è composta da cinque carte.
- Il giocatore sceglie liberamente quali carte cambiare.
- Le carte selezionate vengono messe in fondo al mazzo.
- Vengono pescate altrettante carte dalla cima.
- Al termine del Mulligan il mazzo viene mescolato.
- È possibile effettuare un solo Mulligan.
- Se si mantiene la mano iniziale, non viene effettuato alcun nuovo mescolamento.

Il Main Deck deve contenere esattamente 50 carte per poter avviare il Test Hand.

Il Ride Deck rimane sempre separato dal Main Deck.

### Versionamento

Le versioni dei Deck servono a mantenere uno storico affidabile delle composizioni utilizzate.

Quando una versione viene utilizzata per registrare un match o salvare un Test Hand, non può più essere modificata. Qualsiasi modifica successiva deve essere effettuata creando una nuova versione.

Questo permette di mantenere coerenti i dati storici e di associare ogni risultato alla composizione effettivamente utilizzata.

### Funzionalità escluse

Alcune funzionalità inizialmente considerate sono state escluse dall'attuale sviluppo:

- Mulligan automatico.
- Mulligan intelligente.
- Simulazioni batch delle mani iniziali.
- Statistiche aggregate generate dalle simulazioni batch.
- Sezione Analytics dedicata alla frequenza delle singole carte.

Il Test Hand rimane quindi uno strumento di simulazione manuale, senza automatismi che decidano quali carte tenere o cambiare.