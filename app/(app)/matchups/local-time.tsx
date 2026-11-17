"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

const formatter = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "medium",
  timeStyle: "short",
});

// Da usare solo nel browser: formatta una data ISO (UTC) nel fuso orario locale.
export function formatLocal(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : formatter.format(date);
}

// Valore per <input type="datetime-local"> nel fuso orario locale.
export function toLocalInput(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// Il server non conosce il fuso dell'utente: fino al montaggio nel browser mostra un segnaposto.
export default function LocalTime({ iso }: { iso: string }) {
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
  return <time dateTime={iso}>{mounted ? formatLocal(iso) : "…"}</time>;
}