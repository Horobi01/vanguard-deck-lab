# Vanguard Deck Lab

**Vanguard Deck Lab** è un'applicazione web dedicata ai giocatori di **Cardfight!! Vanguard (D Standard)**, progettata per gestire i propri deck, analizzarne la composizione e monitorarne le prestazioni nel tempo.

La piattaforma offre strumenti per la costruzione dei deck, la simulazione delle mani iniziali, l'analisi delle statistiche e il tracciamento dei matchup, con particolare attenzione alla gestione delle versioni e alla condivisione tra giocatori.

L'interfaccia è interamente in italiano e mantiene la terminologia inglese standard del gioco.

## Stack tecnologico

- **Frontend:** Next.js 16 (App Router), React 19 e TypeScript
- **Backend:** Next.js Server Actions
- **Database:** PostgreSQL
- **ORM / Database access:** SQL
- **Autenticazione:** Better Auth
- **Styling:** Tailwind CSS 4 e CSS dedicato
- **Grafici:** Recharts

## Funzionalità

### Card Database

Catalogo delle carte con ricerca e filtri per:
- Nome e codice carta.
- Nation, Grade e tipo.
- Trigger.
- Set e rarità.
- Scheda di dettaglio con immagine della carta.

Il database comprende oltre 13.000 carte e supporta le restrizioni ufficiali del formato.

### Deck Builder

Strumento per creare e gestire i propri deck.

- Composizione di Main Deck, Ride Deck e G Deck.
- Ricerca delle carte con filtri e caricamento progressivo.
- Gestione delle quantità e raggruppamento delle carte.
- Validazione delle regole del formato Standard.
- Gestione delle versioni del deck.
- Confronto tra versioni, con evidenza delle carte aggiunte, rimosse e modificate.
- Confronto delle prestazioni registrate dalle diverse versioni.

### Deck Analytics

Analisi della composizione dei deck attraverso grafici e statistiche.

- Distribuzione delle carte per Grade, Trigger e tipologia.
- Analisi delle Unit e degli Order.
- Riepilogo di Main Deck, Ride Deck, Trigger e Perfect Guard.
- Aggiornamento dinamico delle statistiche durante la modifica del deck.
- Statistiche aggregate dei Test Hand salvati.

### Test Hand

Simulatore per provare le mani iniziali dei propri deck.

- Estrazione casuale delle cinque carte iniziali.
- Mulligan manuale secondo le regole di Vanguard.
- Pescate successive e gestione delle carte rimanenti.
- Visualizzazione delle immagini delle carte.
- Salvataggio delle simulazioni per analisi successive.

### Matchups e Match Tracking

Sistema per registrare e analizzare le partite disputate.

- Registrazione di match BO1.
- Tracciamento di vittorie, sconfitte e risultati dei dadi.
- Associazione dei match a una versione specifica del deck.
- Gestione degli archetipi avversari.
- Note personali per ogni partita.
- Strategia, osservazioni e punti di forza e debolezza per matchup.
- Archiviazione e ripristino dei matchup.

**Matchup Matrix**
- Win rate per archetipo avversario.
- Statistiche separate per risultato del match e risultato dei dadi.
- Filtri per versione e matchup archiviati.
- Ordinamento per prestazioni e numero di partite.
- Indicazione dei dati insufficienti per i matchup con pochi risultati.

**Andamento**
- Grafico del win rate cumulativo.
- Filtri temporali: intero storico, ultimi 30 giorni, ultimi 90 giorni o ultimi 20 match.
- Statistiche complessive e per singolo matchup.

### Dashboard

Panoramica delle proprie attività di gioco.

- Numero di deck e match registrati.
- Win rate complessivo.
- Vittorie e sconfitte.
- Andamento delle prestazioni nel tempo.
- Deck più giocato e deck con il miglior win rate.
- Ultimi match e deck modificati.
- Accesso rapido alla creazione di deck e al Test Hand.

### Friends & Shared Decks

Funzionalità social per interagire con altri giocatori.

- Ricerca degli utenti e gestione delle amicizie.
- Invio, accettazione e rifiuto delle richieste.
- Condivisione dei deck con altri utenti.
- Permessi di sola lettura o modifica.
- Gestione e revoca delle condivisioni.
- Accesso ai deck condivisi dagli amici.

Le modifiche effettuate da un utente su un deck condiviso vengono salvate come nuove versioni, mantenendo lo storico del proprietario.

## Sicurezza e gestione dei dati

L'applicazione utilizza PostgreSQL con Row Level Security (RLS) per garantire l'isolamento dei dati tra gli utenti.

- Autenticazione tramite email e password.
- Registrazione pubblica disabilitata.
- Creazione e gestione degli account riservata all'amministratore.
- Deck privati per impostazione predefinita.
- Condivisione accessibile esclusivamente tra utenti che hanno accettato una richiesta di amicizia.
- Validazione delle autorizzazioni anche lato server.

I dati personali delle partite, i matchup e le relative note rimangono privati e non vengono inclusi nelle condivisioni dei deck.

## Installazione

### Requisiti

- Node.js e npm.
- PostgreSQL 13 o superiore.
- Un database PostgreSQL dedicato all'applicazione.

### 1. Database

Crea un database PostgreSQL ed esegui le migrazioni SQL presenti nel progetto, nell'ordine numerico indicato.

Le migrazioni comprendono:
- Creazione dello schema e delle tabelle.
- Configurazione dei permessi e della sicurezza.
- Importazione del catalogo delle carte.
- Gestione delle restrizioni ufficiali.
- Funzionalità per versioni, match, matchup e condivisioni.

Per importare le carte è necessario utilizzare il file `cards.csv` e seguire le istruzioni degli script SQL dedicati.

### 2. Applicazione

Clona il repository e installa le dipendenze:

```bash
npm install
```

Configura le variabili d'ambiente nel file `.env.local`:

| Variabile | Descrizione |
|---|---|
| `DATABASE_URL` | Connessione PostgreSQL utilizzata dall'applicazione |
| `ADMIN_DATABASE_URL` | Connessione amministrativa utilizzata dallo script di inizializzazione |
| Variabili Better Auth | Configurazione dell'autenticazione |

Avvia l'ambiente di sviluppo:

```bash
npm run dev
```

Per creare una build di produzione:

```bash
npm run build
npm run start
```

### Script disponibili

| Comando | Descrizione |
|---|---|
| `npm run dev` | Avvia l'ambiente di sviluppo |
| `npm run build` | Genera la build di produzione |
| `npm run start` | Avvia l'applicazione in produzione |
| `npm run lint` | Esegue il controllo del codice |

## Stato del progetto

**Funzionalità principali implementate:**
- Database delle carte e relative restrizioni.
- Autenticazione e gestione degli utenti.
- Card Database.
- Deck Builder e versionamento.
- Deck Analytics.
- Test Hand.
- Matchups e Match Tracking.
- Dashboard.
- Friends & Shared Decks.
- Confronto delle prestazioni tra versioni.

**Funzionalità ancora da sviluppare:**
- Impostazioni e gestione del profilo.
- Statistiche avanzate.
- Miglioramenti alle funzionalità di importazione ed esportazione.
- Gestione delle simulazioni Test Hand salvate.

## Note

- Il progetto è attualmente focalizzato sul formato D Standard.
- Il catalogo delle carte è gestito centralmente e non può essere modificato dagli utenti.
- I deck possono essere gestiti attraverso versioni successive, mantenendo lo storico delle modifiche.
- I match e le statistiche sono associati alle versioni utilizzate durante le partite.

---

**Vanguard Deck Lab** — Build your deck. Test your strategy. Track your performance.