// ProxyLine e' definito in lib/proxy-layout.ts (il modulo di impaginazione ne ha

import { ProxyLine } from "@/lib/proxy-layout";

// bisogno) e ri-esportato qui per comodita' di chi importa da "./types".
export type { ProxyLine } from "@/lib/proxy-layout";

// Deck dell'utente mostrato nel selettore "Importa da un Deck" (solo id e nome:
// il resto arriva al momento dell'import tramite importDeckVersionForProxy).
export type ProxyDeckOption = { id: string; name: string };

// Limite massimo di carte fisiche (somma delle quantita', non solo carte distinte)
// per singola esportazione PDF. Verificato sia lato client sia lato server.
export const PROXY_MAX_TOTAL_COPIES = 300;

export function totalCopies(lines: readonly ProxyLine[]): number {
    return lines.reduce((sum, line) => sum + line.quantity, 0);
}