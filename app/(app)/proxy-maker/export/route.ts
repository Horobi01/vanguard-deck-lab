import {
  PDFDocument,
  StandardFonts,
  degrees,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import { withoutUser } from "@/lib/db";
import type { RuleCard } from "@/lib/deck-rules";
import {
  CARD_HEIGHT_MM,
  CARD_WIDTH_MM,
  DEFAULT_PROXY_SETTINGS,
  clampProxySettings,
  computeProxyPages,
  type ProxyLine,
  type ProxySettings,
} from "@/lib/proxy-layout";
import { PROXY_MAX_TOTAL_COPIES } from "../types";

// pdf-lib usa Buffer/API Node: la route non puo' girare sull'Edge runtime.
export const runtime = "nodejs";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MM_TO_PT = 72 / 25.4;
const IMAGE_FETCH_CONCURRENCY = 4;
const IMAGE_FETCH_TIMEOUT_MS = 8000;
const CROP_MARK_GAP_PT = 3;
const CROP_MARK_LENGTH_PT = 6;

type ExportRequestLine = { cardId: string; quantity: number };

function parseRequestLines(value: unknown): ExportRequestLine[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > PROXY_MAX_TOTAL_COPIES) {
    return null;
  }
  const lines: ExportRequestLine[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") return null;
    const cardId = (entry as Record<string, unknown>).cardId;
    const quantity = (entry as Record<string, unknown>).quantity;
    if (
      typeof cardId !== "string" ||
      !UUID_PATTERN.test(cardId) ||
      typeof quantity !== "number" ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > PROXY_MAX_TOTAL_COPIES
    ) {
      return null;
    }
    lines.push({ cardId, quantity });
  }
  return lines;
}

async function loadCardsByIds(ids: string[]): Promise<Map<string, RuleCard>> {
  if (!ids.length) return new Map();
  return withoutUser(async (client) => {
    const result = await client.query<{
      id: string;
      name: string;
      card_number: string;
      image_url: string | null;
    }>(
      `SELECT c.id, c.name, COALESCE(c.card_number, c.set_code || '-' || c.number) AS card_number,
              c.image_url
         FROM card c
        WHERE c.id = ANY($1::uuid[])`,
      [ids]
    );
    const map = new Map<string, RuleCard>();
    for (const row of result.rows) {
      // Per la stampa servono solo nome, numero e immagine: gli altri campi di
      // RuleCard restano neutri, non vengono ne' letti ne' mostrati qui.
      map.set(row.id, {
        id: row.id,
        name: row.name,
        cardNumber: row.card_number,
        type: null,
        nation: null,
        grade: null,
        races: [],
        triggerType: null,
        imageUrl: row.image_url,
        isPerfectGuard: false,
      });
    }
    return map;
  });
}

async function fetchImagesWithLimit(
  urls: string[],
  limit: number,
  timeoutMs: number
): Promise<Map<string, Uint8Array | null>> {
  const results = new Map<string, Uint8Array | null>();
  let cursor = 0;
  async function worker() {
    while (cursor < urls.length) {
      const url = urls[cursor++];
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), timeoutMs);
        const response = await fetch(url, { signal: controller.signal });
        clearTimeout(timeout);
        if (!response.ok) {
          results.set(url, null);
          continue;
        }
        const buffer = await response.arrayBuffer();
        results.set(url, new Uint8Array(buffer));
      } catch {
        results.set(url, null);
      }
    }
  }
  const workers = Array.from({ length: Math.min(limit, urls.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

function detectImageType(bytes: Uint8Array): "png" | "jpg" | null {
  if (bytes.length > 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "png";
  }
  if (bytes.length > 2 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    return "jpg";
  }
  return null;
}

function containSize(boxW: number, boxH: number, imgW: number, imgH: number) {
  const boxRatio = boxW / boxH;
  const imgRatio = imgW / imgH;
  if (imgRatio > boxRatio) {
    const w = boxW;
    const h = w / imgRatio;
    return { w, h, x: 0, y: (boxH - h) / 2 };
  }
  const h = boxH;
  const w = h * imgRatio;
  return { w, h, x: (boxW - w) / 2, y: 0 };
}

function truncateToWidth(font: PDFFont, text: string, fontSize: number, maxWidthPt: number): string {
  if (maxWidthPt <= 0) return "";
  if (font.widthOfTextAtSize(text, fontSize) <= maxWidthPt) return text;
  const ellipsis = "…";
  let result = text;
  while (result.length > 0 && font.widthOfTextAtSize(result + ellipsis, fontSize) > maxWidthPt) {
    result = result.slice(0, -1);
  }
  return result.length > 0 ? result + ellipsis : ellipsis;
}

function drawPlaceholder(
  page: PDFPage,
  font: PDFFont,
  name: string,
  boxX: number,
  boxBottomY: number,
  boxW: number,
  boxH: number
) {
  page.drawRectangle({
    x: boxX,
    y: boxBottomY,
    width: boxW,
    height: boxH,
    color: rgb(0.85, 0.85, 0.85),
    borderColor: rgb(0.6, 0.6, 0.6),
    borderWidth: 0.5,
  });
  const fontSize = 7;
  const padding = 4;
  const line = truncateToWidth(font, name, fontSize, boxW - padding * 2);
  const width = font.widthOfTextAtSize(line, fontSize);
  page.drawText(line, {
    x: boxX + (boxW - width) / 2,
    y: boxBottomY + boxH / 2 - fontSize / 2,
    size: fontSize,
    font,
    color: rgb(0.3, 0.3, 0.3),
  });
}

function drawWatermark(page: PDFPage, font: PDFFont, boxX: number, boxBottomY: number, boxW: number, boxH: number) {
  const fontSize = 16;
  const text = "PROXY";
  const width = font.widthOfTextAtSize(text, fontSize);
  page.drawText(text, {
    x: boxX + boxW / 2 - width / 2,
    y: boxBottomY + boxH / 2 - fontSize / 2,
    size: fontSize,
    font,
    color: rgb(0.75, 0.15, 0.15),
    opacity: 0.4,
    rotate: degrees(-30),
  });
}

function drawCaption(
  page: PDFPage,
  font: PDFFont,
  card: RuleCard,
  settings: ProxySettings,
  boxX: number,
  boxBottomY: number,
  boxW: number
) {
  const lines = [
    settings.showName ? card.name : null,
    settings.showCardNumber ? card.cardNumber : null,
  ].filter((value): value is string => Boolean(value));
  if (lines.length === 0) return;

  const fontSize = 5;
  const padding = 2;
  const lineHeight = fontSize + 1;
  const stripHeight = lines.length * lineHeight + padding * 2;

  page.drawRectangle({
    x: boxX,
    y: boxBottomY,
    width: boxW,
    height: stripHeight,
    color: rgb(1, 1, 1),
    opacity: 0.85,
  });

  lines.forEach((text, index) => {
    const truncated = truncateToWidth(font, text, fontSize, boxW - padding * 2);
    page.drawText(truncated, {
      x: boxX + padding,
      y: boxBottomY + stripHeight - padding - (index + 1) * lineHeight + 1,
      size: fontSize,
      font,
      color: rgb(0.05, 0.05, 0.05),
    });
  });
}

function drawCustomText(
  page: PDFPage,
  font: PDFFont,
  text: string,
  boxX: number,
  boxBottomY: number,
  boxW: number,
  boxH: number
) {
  const fontSize = 4.5;
  const padding = 2;
  const stripHeight = fontSize + padding * 2;
  const topY = boxBottomY + boxH;
  const truncated = truncateToWidth(font, text, fontSize, boxW - padding * 2);

  page.drawRectangle({
    x: boxX,
    y: topY - stripHeight,
    width: boxW,
    height: stripHeight,
    color: rgb(1, 1, 1),
    opacity: 0.7,
  });
  page.drawText(truncated, {
    x: boxX + padding,
    y: topY - stripHeight + padding,
    size: fontSize,
    font,
    color: rgb(0.2, 0.2, 0.2),
  });
}

function drawCutGuide(page: PDFPage, boxX: number, boxBottomY: number, boxW: number, boxH: number) {
  page.drawRectangle({
    x: boxX,
    y: boxBottomY,
    width: boxW,
    height: boxH,
    borderColor: rgb(0.6, 0.6, 0.6),
    borderWidth: 0.5,
    borderDashArray: [2, 2],
  });
}

function drawCropMarks(page: PDFPage, boxX: number, boxBottomY: number, boxW: number, boxH: number) {
  const corners: { x: number; y: number; signX: number; signY: number }[] = [
    { x: boxX, y: boxBottomY + boxH, signX: -1, signY: 1 }, // alto-sinistra
    { x: boxX + boxW, y: boxBottomY + boxH, signX: 1, signY: 1 }, // alto-destra
    { x: boxX, y: boxBottomY, signX: -1, signY: -1 }, // basso-sinistra
    { x: boxX + boxW, y: boxBottomY, signX: 1, signY: -1 }, // basso-destra
  ];
  for (const { x, y, signX, signY } of corners) {
    page.drawLine({
      start: { x: x + signX * CROP_MARK_GAP_PT, y },
      end: { x: x + signX * (CROP_MARK_GAP_PT + CROP_MARK_LENGTH_PT), y },
      thickness: 0.5,
      color: rgb(0, 0, 0),
    });
    page.drawLine({
      start: { x, y: y + signY * CROP_MARK_GAP_PT },
      end: { x, y: y + signY * (CROP_MARK_GAP_PT + CROP_MARK_LENGTH_PT) },
      thickness: 0.5,
      color: rgb(0, 0, 0),
    });
  }
}

export async function POST(request: Request): Promise<Response> {
  let body: { lines?: unknown; settings?: unknown };
  try {
    body = await request.json();
  } catch {
    return new Response("Richiesta non valida.", { status: 400 });
  }

  const requestLines = parseRequestLines(body.lines);
  if (!requestLines) {
    return new Response("Elenco carte non valido.", { status: 400 });
  }
  const totalRequested = requestLines.reduce((sum, line) => sum + line.quantity, 0);
  if (totalRequested > PROXY_MAX_TOTAL_COPIES) {
    return new Response(
      `Hai richiesto ${totalRequested} carte: il massimo per un'esportazione è ${PROXY_MAX_TOTAL_COPIES}.`,
      { status: 400 }
    );
  }

  const rawSettings =
    body.settings && typeof body.settings === "object"
      ? { ...DEFAULT_PROXY_SETTINGS, ...(body.settings as Partial<ProxySettings>) }
      : DEFAULT_PROXY_SETTINGS;
  const settings = clampProxySettings({
    ...rawSettings,
    customText: typeof rawSettings.customText === "string" ? rawSettings.customText : "",
  });

  const cardIds = [...new Set(requestLines.map((line) => line.cardId))];
  const cardsById = await loadCardsByIds(cardIds);
  if (cardsById.size !== cardIds.length) {
    return new Response("Una o più carte non esistono più nel database.", { status: 400 });
  }

  const lines: ProxyLine[] = requestLines.map((line) => ({
    card: cardsById.get(line.cardId)!,
    quantity: line.quantity,
  }));

  const layout = computeProxyPages(lines, settings);
  if (!layout.ok) {
    return new Response(layout.error, { status: 400 });
  }

  // Un'unica richiesta per immagine distinta (mai una per copia), con un numero
  // limitato di fetch in parallelo: anche per deck grandi non si scaricano tutte
  // le immagini insieme.
  const imageUrls = [
    ...new Set(
      lines
        .map((line) => line.card.imageUrl)
        .filter((url): url is string => Boolean(url))
    ),
  ];
  const imageBytes = await fetchImagesWithLimit(imageUrls, IMAGE_FETCH_CONCURRENCY, IMAGE_FETCH_TIMEOUT_MS);

  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const embeddedImages = new Map<string, PDFImage | null>();
  for (const url of imageUrls) {
    const bytes = imageBytes.get(url);
    if (!bytes) {
      embeddedImages.set(url, null);
      continue;
    }
    try {
      const kind = detectImageType(bytes);
      if (kind === "png") embeddedImages.set(url, await pdfDoc.embedPng(bytes));
      else if (kind === "jpg") embeddedImages.set(url, await pdfDoc.embedJpg(bytes));
      else embeddedImages.set(url, null);
    } catch {
      embeddedImages.set(url, null);
    }
  }

  const cardWidthPt = CARD_WIDTH_MM * MM_TO_PT;
  const cardHeightPt = CARD_HEIGHT_MM * MM_TO_PT;
  const pageWidthPt = layout.pageWidthMm * MM_TO_PT;
  const pageHeightPt = layout.pageHeightMm * MM_TO_PT;

  for (const proxyPage of layout.pages) {
    const page = pdfDoc.addPage([pageWidthPt, pageHeightPt]);
    for (const placed of proxyPage.cards) {
      const boxX = placed.xMm * MM_TO_PT;
      const boxTopFromTop = placed.yMm * MM_TO_PT;
      const boxBottomY = pageHeightPt - boxTopFromTop - cardHeightPt;
      const image = placed.card.imageUrl ? embeddedImages.get(placed.card.imageUrl) ?? null : null;

      if (image) {
        const { w, h, x: offX, y: offY } = containSize(cardWidthPt, cardHeightPt, image.width, image.height);
        page.drawImage(image, { x: boxX + offX, y: boxBottomY + offY, width: w, height: h });
      } else {
        drawPlaceholder(page, font, placed.card.name, boxX, boxBottomY, cardWidthPt, cardHeightPt);
      }

      if (settings.watermarkProxy) {
        drawWatermark(page, font, boxX, boxBottomY, cardWidthPt, cardHeightPt);
      }
      if (settings.showName || settings.showCardNumber) {
        drawCaption(page, font, placed.card, settings, boxX, boxBottomY, cardWidthPt);
      }
      if (settings.customText) {
        drawCustomText(page, font, settings.customText, boxX, boxBottomY, cardWidthPt, cardHeightPt);
      }
      if (settings.cutGuides) {
        drawCutGuide(page, boxX, boxBottomY, cardWidthPt, cardHeightPt);
      }
      if (settings.cropMarks) {
        drawCropMarks(page, boxX, boxBottomY, cardWidthPt, cardHeightPt);
      }
    }
  }

  const pdfBytes = await pdfDoc.save();
  return new Response(pdfBytes, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="vanguard-deck-lab-proxy.pdf"',
      "Cache-Control": "no-store",
    },
  });
}