import Form from "next/form";
import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faAnglesLeft,
  faAnglesRight,
  faChevronLeft,
  faChevronRight,
  type IconDefinition,
} from "@fortawesome/free-solid-svg-icons";
import { FILTER_KEYS, buildCardWhere, first, parseFilters } from "@/lib/card-filters";
import { withoutUser } from "@/lib/db";
import { getOptionalUser } from "@/lib/session";

export const instant = false;

const PAGE_SIZE = 48;

type Option = { value: string };
type CardRow = {
  id: string;
  card_number: string;
  name: string;
  image_url: string | null;
  total: string;
};

function PagerButton({
  href,
  label,
  icon,
}: {
  href: string | null;
  label: string;
  icon: IconDefinition;
}) {
  if (!href) {
    return (
      <span aria-hidden="true" className="vdl-pager-btn vdl-pager-off">
        <FontAwesomeIcon icon={icon} />
      </span>
    );
  }

  return (
    <Link href={href} aria-label={label} title={label} className="vdl-pager-btn">
      <FontAwesomeIcon icon={icon} />
    </Link>
  );
}

function FilterSelect({
  name,
  label,
  options,
  value,
}: {
  name: string;
  label: string;
  options: Option[];
  value: string;
}) {
  return (
    <div className="vdl-field">
      <label htmlFor={`f-${name}`}>{label}</label>
      <select
        id={`f-${name}`}
        name={name}
        defaultValue={value}
        className="vdl-input"
      >
        <option value="">Tutti</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.value}
          </option>
        ))}
      </select>
    </div>
  );
}

export default async function CardsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;

  const filters = parseFilters(params);
  const page = Math.max(1, Number.parseInt(first(params.page), 10) || 1);

  const { conditions: where, values } = buildCardWhere(filters);

  const user = await getOptionalUser();

  const data = await withoutUser(async (client) => {
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const options = (sql: string) =>
      client.query<Option>(sql).then((result) => result.rows);

    const cards = await client.query<CardRow>(
      `SELECT
        c.id,
        c.card_number,
        c.name,
        c.image_url,
        count(*) OVER() AS total
      FROM card c
      LEFT JOIN card_set cs ON cs.code = c.set_code
      ${whereSql}
      ORDER BY
        CASE
          WHEN cs.code IN ('PR', 'D-PR')
            OR cs.code LIKE 'BSF%'
            OR cs.code LIKE 'BCS%'
            OR cs.code LIKE 'BRO%'
            OR cs.code LIKE 'BWC%'
            OR cs.code LIKE 'BSL%'
            OR cs.code LIKE 'BSFo%'
          THEN 1
          ELSE 0
        END ASC,
        cs.release_date DESC NULLS LAST,
        cs.code ASC,
        c.card_number ASC
      LIMIT ${PAGE_SIZE} OFFSET $${values.length + 1}`,
      [...values, (page - 1) * PAGE_SIZE]
    );
    const nations = await options("SELECT name AS value FROM nation ORDER BY name");
    const grades = await options(
      `SELECT grade AS value
         FROM (SELECT DISTINCT grade FROM card WHERE grade IS NOT NULL) g
        ORDER BY nullif(regexp_replace(grade, '[^0-9]', '', 'g'), '')::int NULLS LAST, grade`
    );
    const types = await options(
      "SELECT DISTINCT type AS value FROM card WHERE type IS NOT NULL ORDER BY type"
    );
    const triggers = await options(
      `SELECT DISTINCT regexp_replace(trigger_type, ' Trigger$', '') AS value
         FROM card
        WHERE trigger_type IS NOT NULL
        ORDER BY value`
    );
    const sets = await options(`
      SELECT code AS value
      FROM card_set
      ORDER BY
        CASE
          WHEN code IN ('PR', 'D-PR')
            OR code LIKE 'BSF%'
            OR code LIKE 'BCS%'
            OR code LIKE 'BRO%'
            OR code LIKE 'BWC%'
            OR code LIKE 'BSL%'
            OR code LIKE 'BSFo%'
            THEN 1
          ELSE 0
        END ASC,
        release_date DESC NULLS LAST,
        code ASC`
    );
    const rarities = await options(`
      SELECT code AS value
      FROM rarity
      ORDER BY
        CASE code
          -- Rarità standard
          WHEN 'C' THEN 1
          WHEN 'R' THEN 2
          WHEN 'R+' THEN 3
          WHEN 'RR' THEN 4
          WHEN 'RRR' THEN 5

          -- Rarità speciali e parallele
          WHEN 'SP' THEN 10
          WHEN 'SR' THEN 11
          WHEN 'ORR' THEN 12
          WHEN 'ORRR' THEN 13
          WHEN 'FR' THEN 14
          WHEN 'FFR' THEN 15
          WHEN 'SFR' THEN 16
          WHEN 'CR' THEN 17
          WHEN 'BR' THEN 18
          WHEN 'BSR' THEN 19

          -- Rarità premium e collezionistiche
          WHEN 'SEC' THEN 20
          WHEN 'SECP' THEN 21
          WHEN 'SECV' THEN 22
          WHEN 'SER' THEN 23
          WHEN 'SER+' THEN 24
          WHEN 'DSR' THEN 25
          WHEN 'SIR' THEN 26
          WHEN 'SSR' THEN 27
          WHEN 'SSP' THEN 28
          WHEN 'MSP' THEN 29
          WHEN 'LSP' THEN 30
          WHEN 'PGSP' THEN 31

          -- Rarità legate alle serie G / V / D / DZ
          WHEN 'GCR' THEN 40
          WHEN 'GBPR' THEN 41
          WHEN 'GBPR+' THEN 42
          WHEN 'GGR' THEN 43
          WHEN 'RGGR' THEN 44
          WHEN 'RGR' THEN 45
          WHEN 'LGR' THEN 46
          WHEN 'LGRR' THEN 47
          WHEN 'LGRRR' THEN 48
          WHEN 'LGTR' THEN 49
          WHEN 'TGR' THEN 50
          WHEN 'TGR+' THEN 51
          WHEN 'TDR' THEN 52

          -- Rarità di anniversario
          WHEN '10thRRR' THEN 60
          WHEN '10thSEC' THEN 61
          WHEN '10thSP' THEN 62
          WHEN '15thSP' THEN 63

          -- Altre rarità speciali
          WHEN 'EX' THEN 70
          WHEN 'EXC' THEN 71
          WHEN 'EXP' THEN 72
          WHEN 'EXRRR' THEN 73
          WHEN 'EXS' THEN 74
          WHEN 'H' THEN 75
          WHEN 'KR' THEN 76
          WHEN 'SKR' THEN 77
          WHEN 'SNR' THEN 78
          WHEN 'TRR' THEN 79
          WHEN 'T' THEN 80
          WHEN 'TD' THEN 81
          WHEN 'SD' THEN 82
          WHEN 'PR' THEN 90
          WHEN 'Re' THEN 91
          WHEN 'Re+' THEN 92

          ELSE 999
        END,
        code ASC`
    );
    const races = await options("SELECT name AS value FROM race ORDER BY name");

    return { cards: cards.rows, nations, grades, types, triggers, sets, rarities, races };
  });

  const total = data.cards[0] ? Number(data.cards[0].total) : 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const numberFormat = new Intl.NumberFormat("it-IT");

  const baseQuery = new URLSearchParams();
  for (const key of FILTER_KEYS) {
    if (filters[key]) baseQuery.set(key, filters[key]);
  }
  const pageHref = (target: number) => {
    const query = new URLSearchParams(baseQuery);
    if (target > 1) query.set("page", String(target));
    const text = query.toString();
    return text ? `/cards?${text}` : "/cards";
  };
  const exportHref = (scope: "filtered" | "all", format: "csv" | "json") => {
    const query = new URLSearchParams(scope === "filtered" ? baseQuery : undefined);
    query.set("scope", scope);
    query.set("format", format);
    return `/cards/export?${query.toString()}`;
  };

  return (
    <>
      <div className="vdl-head">
        <h1>Card Database</h1>
        <span className="vdl-count vdl-mono">
          {numberFormat.format(total)} carte
        </span>
        {user && (
          <details className="vdl-popover vdl-cards-export">
            <summary>Esporta</summary>
            <div className="vdl-popover-panel">
              <div className="vdl-pop-section">
                <h3>Carte filtrate ({numberFormat.format(total)})</h3>
                <p className="vdl-pop-text">Rispetta ricerca e filtri attivi.</p>
                <div className="vdl-export-links">
                  <a href={exportHref("filtered", "csv")} className="vdl-quiet-button">
                    CSV
                  </a>
                  <a href={exportHref("filtered", "json")} className="vdl-quiet-button">
                    JSON
                  </a>
                </div>
              </div>
              <div className="vdl-pop-section">
                <h3>Catalogo completo</h3>
                <p className="vdl-pop-text">Tutte le carte, senza filtri.</p>
                <div className="vdl-export-links">
                  <a href={exportHref("all", "csv")} className="vdl-quiet-button">
                    CSV
                  </a>
                  <a href={exportHref("all", "json")} className="vdl-quiet-button">
                    JSON
                  </a>
                </div>
              </div>
            </div>
          </details>
        )}
      </div>

      <Form
        key={baseQuery.toString()}
        action="/cards"
        className="vdl-filters"
      >
        <div className="vdl-field vdl-field-wide">
          <label htmlFor="f-q">Nome o numero carta</label>
          <input
            id="f-q"
            name="q"
            defaultValue={filters.q}
            placeholder="Cerca per nome o numero"
            className="vdl-input"
          />
        </div>
        <FilterSelect name="nation" label="Nation" options={data.nations} value={filters.nation} />
        <FilterSelect name="grade" label="Grade" options={data.grades} value={filters.grade} />
        <FilterSelect name="type" label="Tipo" options={data.types} value={filters.type} />
        <FilterSelect name="trigger" label="Trigger" options={data.triggers} value={filters.trigger} />
        <FilterSelect name="set" label="Set" options={data.sets} value={filters.set} />
        <FilterSelect name="rarity" label="Rarità" options={data.rarities} value={filters.rarity} />
        <FilterSelect name="race" label="Race" options={data.races} value={filters.race} />
        <div className="vdl-actions">
          <button type="submit" className="vdl-btn">
            Applica
          </button>
          <Link href="/cards" className="vdl-quiet">
            Azzera
          </Link>
        </div>
      </Form>

      {data.cards.length === 0 ? (
        <p className="vdl-empty">Nessuna carta trovata con questi filtri.</p>
      ) : (
        <div className="vdl-grid">
          {data.cards.map((card) => (
            <Link key={card.id} href={`/cards/${card.id}`} className="vdl-card">
              <div className="vdl-card-img">
                {card.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={card.image_url}
                    alt={card.name}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  "Nessuna immagine"
                )}
              </div>
              <div className="vdl-card-num vdl-mono">{card.card_number}</div>
              <div className="vdl-card-name">{card.name}</div>
            </Link>
          ))}
        </div>
      )}

      {total > 0 && (
        <div className="vdl-pager">
          <PagerButton
            href={page > 1 ? pageHref(1) : null}
            label="Prima pagina"
            icon={faAnglesLeft}
          />
          <PagerButton
            href={page > 1 ? pageHref(page - 1) : null}
            label="Pagina precedente"
            icon={faChevronLeft}
          />
          <span className="vdl-mono">
            Pagina {page} di {pageCount}
          </span>
          <PagerButton
            href={page < pageCount ? pageHref(page + 1) : null}
            label="Pagina successiva"
            icon={faChevronRight}
          />
          <PagerButton
            href={page < pageCount ? pageHref(pageCount) : null}
            label="Ultima pagina"
            icon={faAnglesRight}
          />
        </div>
      )}
    </>
  );
}