/**
 * "[VGE-DZ-BT17] Cardfight!! Vanguard Booster Pack 17: Parallactic Fate"
 *   -> codice DZ-BT17, titolo "Parallactic Fate"
 * Se il formato non corrisponde non si inventa nulla: il valore resta null.
 */
export function parseExpansionName(raw: unknown): {
  setCode: string | null;
  title: string | null;
} {
  if (typeof raw !== "string") return { setCode: null, title: null };
  const match = raw.trim().match(/^\[([^\]]+)\]\s*(.*)$/);
  if (!match) return { setCode: null, title: null };

  const setCode = match[1].trim().replace(/^VGE-/i, "") || null;
  const rest = match[2];
  const colon = rest.indexOf(":");
  const title = colon === -1 ? "" : rest.slice(colon + 1).trim();
  return { setCode, title: title || null };
}