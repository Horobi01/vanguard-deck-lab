import { cardExportStream, type ExportFormat } from "@/lib/card-export";
import { parseFilters } from "@/lib/card-filters";
import { getOptionalUser } from "@/lib/session";

export async function GET(request: Request) {
  const user = await getOptionalUser();
  if (!user) {
    return new Response("Accedi per esportare le carte.", { status: 401 });
  }

  const params = new URL(request.url).searchParams;
  const format = params.get("format");
  const scope = params.get("scope");
  if (
    (format !== "csv" && format !== "json") ||
    (scope !== "all" && scope !== "filtered")
  ) {
    return new Response("Parametri di esportazione non validi.", { status: 400 });
  }

  const filters = scope === "filtered" ? parseFilters(Object.fromEntries(params)) : null;
  const date = new Date().toISOString().slice(0, 10);
  const name = scope === "filtered" ? "carte-filtrate" : "catalogo-completo";

  return new Response(cardExportStream(format as ExportFormat, filters), {
    headers: {
      "Content-Type":
        format === "csv"
          ? "text/csv; charset=utf-8"
          : "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}-${date}.${format}"`,
      "Cache-Control": "no-store",
    },
  });
}