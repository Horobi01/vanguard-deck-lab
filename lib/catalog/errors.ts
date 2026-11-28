export class CatalogError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null = null) {
    super(message);
    this.name = "CatalogError";
    this.code = code;
  }
}

function sqlState(error: unknown): string | null {
  return typeof error === "object" && error !== null && "code" in error &&
    typeof error.code === "string"
    ? error.code
    : null;
}

/**
 * Errori delle funzioni SQL del catalogo (SQLSTATE VD001..VD004): il messaggio e' gia'
 * in italiano. Qualunque altro errore resta un errore tecnico.
 */
export function toCatalogError(error: unknown): CatalogError {
  if (error instanceof CatalogError) return error;
  const code = sqlState(error);
  const message = error instanceof Error ? error.message : String(error);
  if (code && code.startsWith("VD")) return new CatalogError(message, code);
  return new CatalogError(message, code);
}

export function catalogErrorMessage(error: unknown): string {
  const converted = toCatalogError(error);
  return converted.code?.startsWith("VD") || error instanceof CatalogError
    ? converted.message
    : "Operazione non riuscita. Controlla i dettagli nello storico.";
}