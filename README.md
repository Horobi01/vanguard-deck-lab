# Vanguard Deck Lab

<div align="center">

**Uno spazio completo per costruire, testare e analizzare deck di Cardfight!! Vanguard D Standard.**

[Funzionalità](#funzionalità) · [Stack](#stack-tecnologico) · [Avvio rapido](#avvio-rapido) · [Configurazione](#configurazione) · [Struttura](#struttura-del-progetto)

</div>

---

Vanguard Deck Lab è un'applicazione web pensata per accompagnare i giocatori dalla selezione delle carte alla registrazione delle prestazioni in partita.

La piattaforma include un catalogo aggiornabile, deck builder con versionamento, simulatore di mani iniziali, analisi statistiche, tracking dei matchup e condivisione dei deck tra amici. Interfaccia e contenuti sono in italiano, mentre i termini ufficiali del gioco restano fedeli alla terminologia internazionale.

## Funzionalità

### Card Database

- Ricerca per nome, codice carta e testo dei filtri.
- Filtri per nation, grade, tipo, trigger, set e rarità.
- Scheda dedicata con immagine e dati della carta.
- Esportazione dell'intero catalogo o delle sole carte filtrate in CSV o JSON.
- Sincronizzazione amministrativa tramite API ufficiale o file CSV/JSON.
- Anteprima completa prima dell'applicazione: carte nuove, già presenti, invalide e da verificare.
- Le carte del catalogo già presenti non vengono sovrascritte.

### Deck Builder

- Gestione separata di Main Deck, Ride Deck e G Zone.
- Ricerca delle carte con filtri e caricamento progressivo.
- Controllo delle quantità e validazione delle regole D Standard.
- Creazione di nuove versioni senza perdere lo storico.
- Confronto tra versioni: carte aggiunte, rimosse e modifiche alle quantità.
- Statistiche del deck aggiornate durante la modifica.
- Condivisione con amici in sola lettura o con permesso di modifica.

### Test Hand

- Estrazione delle cinque carte iniziali.
- Mulligan manuale e pescate successive.
- Gestione delle carte rimaste nel mazzo.
- Visualizzazione delle immagini per ogni carta estratta.
- Salvataggio delle simulazioni e accesso alle statistiche aggregate.

### Matchups e Match Tracking

- Registrazione dei match e dei relativi risultati.
- Associazione a deck e versione utilizzata.
- Gestione degli archetipi avversari.
- Note personali, strategia e osservazioni per matchup.
- Archiviazione e ripristino dei matchup.
- Confronto per matchup con matrici, distribuzioni e win rate.
- Andamento dei risultati cumulativi con filtri temporali.

### Dashboard e Analytics

- Riepilogo di deck, match e win rate complessivo.
- Deck più giocato e deck con il miglior win rate.
- Ultimi match e ultimi deck modificati.
- Distribuzione per grade, trigger e tipologia.
- Analisi delle Unit, degli Order e del riepilogo del mazzo.
- Statistiche delle simulazioni Test Hand salvate.

### Amici e Impostazioni

- Ricerca utenti e gestione delle richieste di amicizia.
- Invio, accettazione e rifiuto delle richieste.
- Gestione dei permessi di condivisione dei deck.
- Modifica del profilo, cambio password e elenco delle sessioni attive.
- Eliminazione dell'account, con protezione dell'ultimo amministratore attivo.

### Amministrazione

- Creazione degli account utente dalla dashboard amministrativa.
- Registrazione disabilitata: gli account vengono creati dall'amministratore.
- Gestione centralizzata del catalogo delle carte.
- Sincronizzazione tracciata con stato, anteprima, storico e cancellazione del run attivo.

## Stack tecnologico

| Area | Tecnologia |
|---|---|
| Framework | Next.js 16 App Router |
| UI | React 19, TypeScript |
| Styling | Tailwind CSS 4, CSS dedicato |
| Grafici | Recharts |
| Autenticazione | Better Auth |
| Database | PostgreSQL |
| Driver database | `pg` |
| Validazione | Zod |
| Import CSV/JSON | `csv-parse` / `csv-stringify` |

## Architettura

- Server Components e Server Actions per accesso ai dati e mutazioni.
- Better Auth per sessioni, account e gestione dei ruoli.
- Pool PostgreSQL condiviso dall'applicazione.
- Row Level Security applicata alle tabelle private tramite `app.user_id`.
- Accesso al catalogo pubblico separato dalle operazioni protette dagli utenti.
- Catalogo sincronizzabile da API ufficiale o caricamento file.
- Le modifiche ai deck condivisi vengono gestite come nuove versioni dello storico.

## Avvio rapido

### Requisiti

- Node.js 20 o superiore
- npm
- PostgreSQL 13 o superiore

### Installazione

```bash
git clone https://github.com/Horobi01/vanguard-deck-lab.git
cd vanguard-deck-lab
npm install
```

Crea il file `.env.local` seguendo l'esempio nella sezione [Configurazione](#configurazione), quindi avvia l'applicazione:

```bash
npm run dev
```

Apri `http://localhost:3000`.

### Comandi

| Comando | Descrizione |
|---|---|
| `npm run dev` | Avvia Next.js in sviluppo |
| `npm run build` | Crea la build di produzione |
| `npm run start` | Avvia la build prodotta |
| `npm run lint` | Esegue ESLint |

## Configurazione

Le variabili seguenti sono necessarie o supportate dall'applicazione.

| Variabile | Obbligatoria | Descrizione |
|---|---:|---|
| `DATABASE_URL` | Si | Stringa di connessione PostgreSQL usata da Next.js, Better Auth e RLS |
| `BETTER_AUTH_SECRET` | Si | Segreto di firma usato da Better Auth |
| `BETTER_AUTH_URL` | Si | URL pubblico dell'applicazione, per esempio `http://localhost:3000` |
| `ADMIN_DATABASE_URL` | Solo bootstrap | Connessione amministrativa usata dallo script di creazione del primo admin |
| `CATALOG_USER_AGENT` | No | User-Agent personalizzato per le richieste al catalogo ufficiale |

Esempio locale:

```dotenv
DATABASE_URL=postgresql://vdl_app:password@localhost:5432/vanguard_deck_lab
BETTER_AUTH_SECRET=un-segreto-lungo-e-casuale
BETTER_AUTH_URL=http://localhost:3000
ADMIN_DATABASE_URL=postgresql://postgres:password@localhost:5432/vanguard_deck_lab
# CATALOG_USER_AGENT=VanguardDeckLabCardCatalogImporter/1.0
```

Non utilizzare valori dell'ambiente locale o credenziali reali nei commit. `.env.local` è già escluso dal controllo Git.

## Database e primo utente

Il progetto usa un database PostgreSQL con tabelle applicative, funzioni SQL e policy RLS. Prima di avviare l'applicazione, il database deve già essere inizializzato con lo schema previsto dal progetto.

### Primo amministratore

La registrazione pubblica è disabilitata. È disponibile lo script `scripts/seed-admin.ts` per creare il primo account amministratore con un utente PostgreSQL privilegiato:

```bash
ADMIN_DATABASE_URL=postgresql://postgres:password@localhost:5432/vanguard_deck_lab \
npx tsx scripts/seed-admin.ts \
  admin@example.com \
  "Nome Admin" \
  nomeutente \
  "password-sicura"
```

Lo script richiede `tsx` disponibile nell'ambiente. Dopo la creazione è possibile accedere da `/login` e usare `/admin` per creare ulteriori utenti.

## Sincronizzazione del catalogo

Gli amministratori possono aprire `/admin/card-sync` e scegliere una delle due sorgenti:

- **API ufficiale:** selezione fino a 20 espansioni D Standard.
- **File:** importazione di CSV o JSON con un limite configurato di 30 MB per i payload.

Ogni sincronizzazione viene valutata prima dell'applicazione. L'amministratore può controllare anteprima, validazione, duplicati e carte non valide, quindi confermare o annullare il run.

## Sicurezza dei dati

- Password gestite da Better Auth.
- Registrazione pubblica disabilitata.
- Creazione account riservata agli amministratori.
- Deck privati per impostazione predefinita.
- Condivisione consentita solo dopo l'accettazione dell'amicizia.
- Dati utente isolati tramite sessioni PostgreSQL e RLS.
- Operazioni sensibili protette anche lato server.
- Partite, matchup e note personali non vengono inclusi nelle condivisioni dei deck.

## Struttura del progetto

```text
app/
  (app)/                 Sezioni dell'applicazione autenticata
    dashboard/           Panoramica personale
    cards/               Card Database ed esportazione
    decks/               Deck Builder, versioni e condivisioni
    analytics/           Analisi dei deck
    test-hand/           Simulatore delle mani iniziali
    matchups/            Match, matchup e matrici
    friends/             Amicizie e deck condivisi
    settings/            Profilo, password e sessioni
    admin/               Utenti e Card Database Sync
  api/auth/[...all]/     Route Better Auth
lib/
  auth.ts                Configurazione Better Auth
  db.ts                  Pool PostgreSQL e helper RLS
  catalog/               Importazione, validazione e applicazione del catalogo
  deck-analytics.ts      Calcoli delle statistiche deck
  deck-rules.ts          Regole di composizione
  matchup-stats.ts       Elaborazione delle statistiche matchup
  test-hand-stats.ts     Statistiche delle mani iniziali
scripts/
  seed-admin.ts          Bootstrap del primo account amministratore
```

## Stato del progetto

Le funzionalità principali sono implementate: catalogo, account, deck builder, versionamento, analytics, Test Hand, tracking dei match, matchup, amici, condivisione, esportazione e sincronizzazione del catalogo.

Il progetto è sviluppato principalmente per il formato D Standard. Le novità introdotte nel catalogo ufficiale vengono gestite dalla pipeline amministrativa con anteprima e verifiche prima dell'inserimento.

---

<div align="center">

**Vanguard Deck Lab** — Build your deck. Test your strategy. Track your performance.

</div>
