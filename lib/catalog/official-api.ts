import { z } from "zod";
import { CatalogError } from "./errors";

// Endpoint e parametri esattamente come nello script collect_expansions.py.
export const API_URL = "https://en.cf-vanguard.com/manage/en-api/cards";
const REFERER = "https://en.cf-vanguard.com/cardlist/";
const PER_PAGE = 24;
const MAX_PAGES = 500;

export type FetchOptions = {
  userAgent?: string;
  delayMs?: number;
  timeoutMs?: number;
  maxRetries?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
};

type ResolvedOptions = Required<FetchOptions>;

function resolveOptions(options: FetchOptions): ResolvedOptions {
  return {
    userAgent:
      options.userAgent ??
      process.env.CATALOG_USER_AGENT ??
      "VanguardDeckLabCardCatalogImporter/1.0",
    delayMs: options.delayMs ?? 750,
    timeoutMs: options.timeoutMs ?? 45_000,
    maxRetries: options.maxRetries ?? 4,
    fetchImpl: options.fetchImpl ?? fetch,
    sleep: options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms))),
  };
}

const payloadSchema = z.object({
  items: z.array(z.record(z.string(), z.unknown())),
  total: z.coerce.number().optional(),
  per_page: z.coerce.number().optional(),
  page: z.coerce.number().optional(),
});

type Payload = z.infer<typeof payloadSchema>;

class RetryableError extends Error {
  readonly retryAfterMs: number | null;

  constructor(message: string, retryAfterMs: number | null) {
    super(message);
    this.retryAfterMs = retryAfterMs;
  }
}

function retryAfterMs(response: Response): number | null {
  const seconds = Number(response.headers.get("retry-after"));
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 60) * 1000 : null;
}

async function fetchPage(
  expansionId: number,
  page: number,
  options: ResolvedOptions
): Promise<Payload> {
  const url = new URL(API_URL);
  url.searchParams.set("expansion", String(expansionId));
  url.searchParams.set("sort", "no");
  url.searchParams.set("page", String(page));
  url.searchParams.set("per_page", String(PER_PAGE));

  const where = `espansione ${expansionId}, pagina ${page}`;
  let wait = 0;
  let lastError = "";

  for (let attempt = 0; attempt <= options.maxRetries; attempt++) {
    if (attempt > 0) await options.sleep(wait);
    try {
      const response = await options.fetchImpl(url, {
        headers: {
          "User-Agent": options.userAgent,
          Accept: "application/json, text/plain, */*",
          Referer: REFERER,
        },
        signal: AbortSignal.timeout(options.timeoutMs),
      });

      if (response.status === 429 || response.status >= 500) {
        throw new RetryableError(`risposta ${response.status}`, retryAfterMs(response));
      }
      if (!response.ok) {
        throw new CatalogError(`Il sito ha risposto ${response.status} (${where}).`);
      }

      let json: unknown;
      try {
        json = await response.json();
      } catch {
        throw new CatalogError(`Risposta non JSON dal sito (${where}).`);
      }
      const parsed = payloadSchema.safeParse(json);
      if (!parsed.success) {
        throw new CatalogError(`Formato dell'API inatteso (${where}).`);
      }
      return parsed.data;
    } catch (error) {
      if (error instanceof CatalogError) throw error;
      lastError = error instanceof Error ? error.message : String(error);
      wait =
        error instanceof RetryableError && error.retryAfterMs !== null
          ? error.retryAfterMs
          : Math.min(30_000, 1000 * 2 ** attempt);
    }
  }

  throw new CatalogError(
    `Richiesta non riuscita dopo ${options.maxRetries + 1} tentativi (${where}): ${lastError}`
  );
}

export type ApiPage = {
  expansionId: number;
  page: number;
  totalPages: number;
  total: number;
  items: Record<string, unknown>[];
};

/** Pagine di un'espansione, con pausa tra una richiesta e l'altra. */
export async function* fetchExpansionPages(
  expansionId: number,
  fetchOptions: FetchOptions = {}
): AsyncGenerator<ApiPage> {
  const options = resolveOptions(fetchOptions);

  const first = await fetchPage(expansionId, 1, options);
  const perPage = first.per_page && first.per_page > 0 ? first.per_page : PER_PAGE;
  const total = first.total ?? first.items.length;
  const totalPages = total > 0 ? Math.ceil(total / perPage) : 1;
  if (totalPages > MAX_PAGES) {
    throw new CatalogError(
      `L'API dichiara ${total} carte per l'espansione ${expansionId}: troppe, controllo interrotto.`
    );
  }

  yield { expansionId, page: 1, totalPages, total, items: first.items };

  for (let page = 2; page <= totalPages; page++) {
    await options.sleep(options.delayMs);
    const data = await fetchPage(expansionId, page, options);
    yield { expansionId, page, totalPages, total, items: data.items };
  }
}