# Vanguard Deck Lab

Applicazione web per esplorare le carte di **Cardfight!! Vanguard** e creare e gestire i propri deck.

## Funzionalità

- Catalogo carte con ricerca e filtri.
- Creazione e modifica dei deck, con controllo delle zone Main, Ride e G.
- Accesso con account e dati salvati su PostgreSQL.

## Avvio in locale

Servono Node.js e un database PostgreSQL configurato per l'applicazione.

1. Installa le dipendenze: `npm install`
2. Crea `.env.local` e configura `DATABASE_URL` con la connessione al database.
3. Avvia l'app: `npm run dev`
4. Apri [http://localhost:3000](http://localhost:3000).

## Tecnologie

Next.js, React, TypeScript, Better Auth e PostgreSQL.
