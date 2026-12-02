# Vanguard Deck Lab

<div align="center">

**Build your deck. Test your strategy. Track your performance.**

A complete platform for building, testing, and analyzing *Cardfight!! Vanguard D Standard* decks.

[Features](#features) · [Tech Stack](#tech-stack) · [Installation](#installation) · [Configuration](#configuration) · [Architecture](#architecture) · [Disclaimer](#disclaimer)

</div>

---

## Overview

**Vanguard Deck Lab** is a web application dedicated to *Cardfight!! Vanguard*, designed to provide players with a complete environment for building, testing, managing, and analyzing their decks in the **D Standard** format.

The platform brings together all the tools needed to support players throughout the entire process, from deck construction and game preparation to match tracking and performance analysis.

Main features include:

- Comprehensive card database with advanced search and filtering.
- Deck Builder with Main Deck, Ride Deck, and G Zone management.
- Deck versioning and configuration comparison.
- Test Hand simulator for analyzing opening hands and draw probabilities.
- Match tracking and matchup management.
- Dashboard and advanced analytics.
- Friend management and deck sharing.
- Administrative dashboard for user management and card database synchronization.

The interface is entirely in Italian, while game terminology follows the official international naming conventions.

## Features

### Card Database

A centralized database for browsing and searching *Cardfight!! Vanguard* cards.

- Search by card name, card number, and text.
- Filters by Nation, Grade, type, Trigger, set, and rarity.
- Detailed card pages with images and card information.
- Export of the entire database or filtered results in CSV and JSON formats.
- Administrative synchronization through the official API or CSV/JSON file imports.
- Import previews with classification of new, existing, invalid, and review-required cards.
- Existing card data is protected and never overwritten during synchronization.

Export functionality is available to authenticated users through `/cards/export`.

### Deck Builder

A complete tool for creating, editing, and organizing decks.

- Separate management of Main Deck, Ride Deck, and G Zone.
- Card search with filters and progressive result loading.
- Quantity management and D Standard deck composition validation.
- Creation of new deck versions while preserving modification history.
- Version comparison highlighting added cards, removed cards, and quantity changes.
- Real-time deck statistics while editing.
- Deck sharing with friends, supporting read-only and editing permissions.

### Test Hand

A simulator designed to test deck consistency and analyze the probability of drawing specific cards during the opening stages of a game.

- Five-card opening hand simulation.
- Manual Mulligan management.
- Simulation of subsequent draws.
- Management of cards in hand and cards remaining in the deck.
- Card image visualization for drawn cards.
- Simulation saving.
- Access to aggregated statistics from saved simulations.

### Match Tracking and Matchups

A match tracking system for recording games and monitoring performance against different opposing archetypes.

- Match and result registration.
- Association of each match with the deck and specific version used.
- Opposing archetype management.
- Personal notes, strategies, and matchup observations.
- Matchup archiving and restoration.
- Comparative analysis through the Matchup Matrix.
- Result distribution and Win Rate calculation.
- Cumulative performance trends with time-based filters.

### Dashboard and Analytics

A comprehensive overview of player activity and deck performance.

- Overall summary of decks, matches, and Win Rate.
- Identification of the most-played deck and the deck with the highest Win Rate.
- Overview of recent matches and recently modified decks.
- Card distribution by Grade, Trigger, and type.
- Unit and Order analysis.
- Deck composition summary.
- Aggregated statistics from saved Test Hand simulations.

### Friends and Sharing

Social features for interacting with other players and sharing deck configurations.

- Search for registered users.
- Sending, accepting, and declining friend requests.
- Friend management.
- Deck sharing.
- Configuration of access and editing permissions for shared decks.

### Account and Settings

Management of personal information and account security.

- Profile information editing.
- Password changes.
- Active session management.
- Account deletion.
- Protection against deleting the last active administrator.

### Administration

A dedicated area for managing users and the card database.

- User account creation through the administrative dashboard.
- Public registration disabled.
- Centralized card database management.
- Catalog synchronization with preview and data validation.
- Synchronization history.
- Process monitoring and recovery of abandoned runs.

## Tech Stack

| Area | Technology |
|---|---|
| Framework | Next.js 16 – App Router |
| UI | React 19 |
| Language | TypeScript |
| Styling | Tailwind CSS 4, custom CSS |
| Charts | Recharts |
| Authentication | Better Auth |
| Database | PostgreSQL |
| Database Driver | `pg` |
| Validation | Zod |
| CSV Import | `csv-parse` |
| CSV Export | `csv-stringify` |

## Architecture

The application follows an architecture based on Next.js server-side capabilities, with centralized database access and permission management at both the application and database levels.

Main architectural components:

- **Next.js App Router:** application pages and feature organization.
- **Server Components and Server Actions:** server-side data access and mutations.
- **Better Auth:** authentication, sessions, and role management.
- **PostgreSQL:** relational database for persistent storage.
- **Connection Pool:** shared PostgreSQL connection pool.
- **Row Level Security (RLS):** private data isolation through the `app.user_id` context.
- **Public Card Database:** read access to the card catalog separated from administrative operations.
- **Catalog Sync:** import, validation, and application pipeline for new cards.
- **Database Functions:** catalog write operations handled by SQL functions restricted to administrators.
- **Deck Versioning:** modifications are managed through new versions while preserving historical data.

## Installation

### Requirements

- Node.js 20 or later.
- npm.
- PostgreSQL 13 or later.

### Clone the repository

```bash
git clone https://github.com/Horobi01/vanguard-deck-lab.git
cd vanguard-deck-lab
```

### Install dependencies

```bash
npm install
```

### Environment configuration

Create a `.env.local` file in the project root and configure the required environment variables.

See the [Configuration](#configuration) section for details.

### Start the application

```bash
npm run dev
```

The application will be available at:

```text
http://localhost:3000
```

### Available commands

| Command | Description |
|---|---|
| `npm run dev` | Starts Next.js in development mode |
| `npm run build` | Generates the production build |
| `npm run start` | Starts the production application |
| `npm run lint` | Runs ESLint |

## Configuration

The application uses environment variables to configure the database, authentication, and administrative operations.

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection used by Next.js, Better Auth, and RLS. |
| `BETTER_AUTH_SECRET` | Yes | Secret used by Better Auth for signing and session management. |
| `BETTER_AUTH_URL` | Yes | Public application URL. |
| `ADMIN_DATABASE_URL` | Bootstrap only | Privileged PostgreSQL connection used to create the first administrator. |
| `CATALOG_USER_AGENT` | No | Custom User-Agent for requests to the official card catalog. |

### Configuration example

```dotenv
DATABASE_URL=postgresql://vdl_app:password@localhost:5432/vanguard_deck_lab
BETTER_AUTH_SECRET=a-long-and-random-secret
BETTER_AUTH_URL=http://localhost:3000

ADMIN_DATABASE_URL=postgresql://postgres:password@localhost:5432/vanguard_deck_lab

# CATALOG_USER_AGENT=VanguardDeckLabCardCatalogImporter/1.0
```

**Important:** Never commit real credentials or local environment values to the repository. The `.env.local` file is already excluded from Git.

## Database and Initial Administrator

The project uses PostgreSQL with application tables, SQL functions, and Row Level Security policies.

Before starting the application, the database must be initialized with the project schema and all required migrations.

In particular, the following migrations are required for administrative protections and card catalog synchronization:

| Migration | Description |
|---|---|
| `009` | Introduces `is_active_admin(role, banned)` and a trigger that prevents deleting, demoting, or banning the last active administrator. |
| `010` | Introduces the tables and SQL functions required for card catalog synchronization. |

### Creating the first administrator

Public registration is disabled. User accounts can only be created by administrators.

The project includes the following script for initializing the first administrator account:

```text
scripts/seed-admin.ts
```

The script creates the first administrator using a privileged PostgreSQL connection.

Example:

```bash
ADMIN_DATABASE_URL=postgresql://postgres:password@localhost:5432/vanguard_deck_lab \
npx tsx scripts/seed-admin.ts \
  admin@example.com \
  "Admin Name" \
  username \
  "secure-password"
```

The script requires `tsx` to be available in the environment.

After creating the first administrator:

1. Access the application through `/login`.
2. Sign in using the administrator credentials.
3. Open the administrative dashboard at `/admin`.
4. Create additional user accounts.

## Card Database Synchronization

The Card Database can be updated directly through the administrative section:

```text
/admin/card-sync
```

Two import methods are available.

### Official API

Imports cards directly from the official card catalog.

- Enter one or more expansion IDs.
- Separate IDs using commas.
- Maximum of 20 expansions per synchronization.
- Only cards belonging to the D Standard format are imported.

### File Import

Imports an external catalog using CSV or JSON files.

- CSV structure based on the 19 columns of `cards.csv`.
- Required fields: `name` and `card_number`.
- Maximum file size: 25 MB.
- Maximum of 20,000 rows.

### Synchronization Process

Each import is processed through a pipeline that separates data retrieval from its actual application to the card database.

Before applying any changes, administrators can review and validate all import results.

**1. Process Initialization**

Submitting the import form creates a new synchronization run.

Retrieved cards are normalized, processed using any configured overrides, and validated.

**2. Staging and Classification**

Imported data is stored in a staging table and classified into four categories:

| Status | Description |
|---|---|
| **New** | Valid cards available for import. They may include non-blocking warnings, such as a missing image. |
| **Requires Review** | Cards containing unrecognized or incomplete information, such as an unknown type, unsupported Nation, Trigger Unit without a Trigger, or an undetermined `card_kind`. |
| **Invalid** | Cards without a name, with missing or malformed `card_number`, cards outside the Standard format, or duplicates within the source. In case of duplicates, the first valid occurrence is considered. |
| **Already Exists** | Cards whose `set_code` + `number` key already exists in the database. |

**3. Preview and Validation**

Before applying the import, administrators can:

- Browse cards by classification status.
- View individual card details.
- Navigate results displayed in pages of 50 items.
- Edit the name and release date of new sets.
- Review warnings and validation errors.

A set can also be applied without a name or release date, but only after explicit administrator confirmation.

**4. Apply or Cancel**

Once the review is complete, administrators can choose between:

- **Apply N New Cards:** inserts only cards classified as new.
- **Cancel:** closes the run without writing anything to the card database.

### Existing Card Protection

Synchronization is designed to be strictly incremental.

Existing cards are never updated or overwritten by the import process.

This behavior is enforced by the SQL function `catalog_apply_run`, which is the only authorized entry point for catalog writes.

Database operations use:

```sql
INSERT ... ON CONFLICT DO NOTHING
```

This protection applies to the following tables:

- `card`
- `card_set`
- `rarity`
- `race`
- `card_race`

### Data Overrides

The `catalog_override` table allows administrators to correct individual new card records before validation.

The table contains the following fields:

| Field | Description |
|---|---|
| `set_code` | Expansion code. |
| `number` | Card identification number. |
| `field` | Field to modify. |
| `value` | New value to apply. |
| `reason` | Reason for the modification. |

Overrides are managed directly through SQL. There is currently no dedicated administrative interface.

Setting `value` to `NULL` clears the corresponding field.

### Run Management and Data Retention

The system manages synchronization history and recovery of interrupted processes.

- Only one active run can exist at a time, including during the preview stage.
- Synchronization history is retained permanently.
- Staging data is retained for 90 days after a run is closed.
- Expired staging data is deleted when the next run starts.
- A running process without activity signals for more than 5 minutes is marked as `Failed` when a new synchronization starts.
- Runs are persisted in the database and do not require a separate worker.
- Activity signals and recovery procedures are used to identify abandoned processes.

Card database tables are protected by RLS and can only be accessed by active administrators. SQL functions independently verify the administrator role before executing operations.

## Security

Data security and permission separation are enforced at both the application and database levels.

The main implemented security measures include:

- Authentication and password management through Better Auth.
- Public registration disabled.
- User account creation restricted to administrators.
- Protection of the last active administrator.
- Decks are private by default.
- Deck sharing is only permitted between users who have accepted a friend request.
- User data isolation through PostgreSQL sessions and Row Level Security.
- Server-side authorization checks.
- Administrative operations protected by dedicated SQL functions.
- Matches, matchups, and personal notes are excluded from shared deck content.
- Card database modifications are restricted to administrators and the controlled import process.

## Project Structure

```text
vanguard-deck-lab/
│
├── app/
│   ├── (app)/
│   │   ├── dashboard/       # Personal dashboard
│   │   ├── cards/           # Card Database and exports
│   │   ├── decks/           # Deck Builder, versions, and sharing
│   │   ├── analytics/       # Deck analytics and statistics
│   │   ├── test-hand/       # Opening hand simulator
│   │   ├── matchups/        # Matches, matchups, and Matchup Matrix
│   │   ├── friends/         # Friends and shared decks
│   │   ├── settings/        # Profile, password, and sessions
│   │   └── admin/           # Administration and Card Database Sync
│   │
│   └── api/
│       └── auth/
│           └── [...all]/    # Better Auth routes
│
├── lib/
│   ├── auth.ts              # Better Auth configuration
│   ├── db.ts                # PostgreSQL pool and RLS helpers
│   ├── catalog/             # Catalog import, validation, and application
│   ├── deck-analytics.ts    # Deck statistics calculations
│   ├── deck-rules.ts        # Deck composition rules
│   ├── matchup-stats.ts     # Matchup statistics processing
│   └── test-hand-stats.ts   # Opening hand statistics
│
└── scripts/
    └── seed-admin.ts        # Initial administrator bootstrap
```

## Disclaimer

**Vanguard Deck Lab is an independent, unofficial fan-made project**, created out of a passion for *Cardfight!! Vanguard*.

*Cardfight!! Vanguard*, its trademarks, characters, illustrations, card names, and all other franchise-related content are the property of their respective owners, including **Bushiroad Inc.**

Vanguard Deck Lab is not affiliated with, associated with, sponsored by, or endorsed by Bushiroad Inc. or any other companies involved in the production and distribution of the franchise.

This project is developed exclusively for personal, non-commercial, and community-oriented purposes, **without any commercial intent or profit motive**. No payment is required to use its features, and the project is not intended to commercially exploit the intellectual property of third parties.

Images, text, symbols, and other content related to *Cardfight!! Vanguard* are used solely to identify and support the application's features and remain the property of their respective owners.

All rights to trademarks and original materials remain reserved to their respective owners.

**Vanguard Deck Lab does not claim any ownership over the Cardfight!! Vanguard franchise or its original content.**

## Acknowledgements

A project born out of a passion for *Cardfight!! Vanguard* and the desire to create a useful tool for the player community.

---

<div align="center">

**Vanguard Deck Lab**

*Build your deck. Test your strategy. Track your performance.*

<sub>Fan-made project · Non-commercial · Not affiliated with Bushiroad Inc.</sub>

</div>