import Link from "next/link";
import { notFound } from "next/navigation";
import { withoutUser } from "@/lib/db";

export const instant = false;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type CardDetail = {
  card_number: string;
  set_code: string;
  name: string;
  type: string | null;
  nation: string | null;
  rarity: string | null;
  grade: string | null;
  power: string | null;
  critical: string | null;
  shield: string | null;
  skill: string | null;
  regulation: string | null;
  illustrator: string | null;
  effect: string | null;
  flavor: string | null;
  trigger_type: string | null;
  trigger_power: string | null;
  image_url: string | null;
  notes: string | null;
  races: string[];
};

export default async function CardDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const card = await withoutUser(async (client) => {
    const result = await client.query<CardDetail>(
      `SELECT c.card_number, c.set_code, c.name, c.type, c.nation, c.rarity, c.grade,
              c.power, c.critical, c.shield, c.skill, c.regulation, c.illustrator,
              c.effect, c.flavor, c.trigger_type, c.trigger_power, c.image_url, c.notes,
              COALESCE(
                (SELECT array_agg(cr.race ORDER BY cr.ord)
                   FROM card_race cr WHERE cr.card_id = c.id),
                '{}'
              ) AS races
         FROM card c
        WHERE c.id = $1`,
      [id]
    );
    return result.rows[0];
  });

  if (!card) {
    notFound();
  }

  const rows: [string, string | null][] = [
    ["Numero", card.card_number],
    ["Set", card.set_code],
    ["Nation", card.nation],
    ["Grade", card.grade],
    ["Tipo", card.type],
    ["Race", card.races.join(" / ")],
    ["Power", card.power],
    ["Critical", card.critical],
    ["Shield", card.shield],
    ["Trigger", card.trigger_type?.replace(/ Trigger$/, "") ?? null],
    ["Potenza trigger", card.trigger_power],
    ["Rarità", card.rarity],
    ["Regulation", card.regulation],
    ["Illustratore", card.illustrator],
  ];

  const texts: [string, string | null][] = [
    ["Skill", card.skill],
    ["Effetto", card.effect],
    ["Flavor", card.flavor],
    ["Note", card.notes],
  ];

  return (
    <>
      <Link href="/cards" className="vdl-back">
        ← Card Database
      </Link>

      <div className="vdl-head">
        <h1>{card.name}</h1>
        <span className="vdl-count vdl-mono">{card.card_number}</span>
      </div>

      <div className="vdl-detail">
        <div className="vdl-detail-img">
          {card.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={card.image_url}
              alt={card.name}
              referrerPolicy="no-referrer"
            />
          ) : (
            "Nessuna immagine"
          )}
        </div>

        <div>
          <dl className="vdl-dl">
            {rows
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <div key={label} style={{ display: "contents" }}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
          </dl>

          {texts
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <section key={label} className="vdl-text">
                <h2>{label}</h2>
                <p>{value}</p>
              </section>
            ))}
        </div>
      </div>
    </>
  );
}