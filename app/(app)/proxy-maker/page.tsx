import { getOptionalUser } from "@/lib/session";
import { withUser } from "@/lib/db";
import ProxyMakerView from "./proxy-maker-view";
import type { ProxyDeckOption } from "./types";

export const instant = false;

export default async function ProxyMakerPage() {
    const user = await getOptionalUser();

    // Senza login l'elenco resta vuoto: l'import di un Deck esistente richiede
    // l'accesso, la ricerca/selezione manuale invece no.
    const decks: ProxyDeckOption[] = user
        ? await withUser(user.id, async (client) => {
            // Nessun filtro owner_id: le RLS (can_read_deck) restituiscono gia' sia i
            // Deck di proprieta' sia quelli condivisi con l'utente.
            const result = await client.query<ProxyDeckOption>(
                `SELECT d.id, d.name
             FROM deck d
            ORDER BY d.is_favorite DESC, d.updated_at DESC, d.name`
            );
            return result.rows;
        })
        : [];

    return (
        <>
            <div className="vdl-head">
                <h1>Proxy Maker</h1>
            </div>
            <ProxyMakerView isLoggedIn={Boolean(user)} decks={decks} />
        </>
    );
}