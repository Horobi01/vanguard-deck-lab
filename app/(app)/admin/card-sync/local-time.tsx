"use client";

export default function LocalTime({ value }: { value: string }) {
  return (
    <time dateTime={value} suppressHydrationWarning>
      {new Date(value).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" })}
    </time>
  );
}