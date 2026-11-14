"use client";

import { useState, type ReactNode } from "react";

const CARD_WIDTH = 220;
const CARD_HEIGHT = 320;
const OFFSET = 16;
const MARGIN = 8;

// Posiziona il popup accanto al punto indicato, restando dentro la finestra.
function place(x: number, y: number) {
  const fitsRight = x + OFFSET + CARD_WIDTH + MARGIN <= window.innerWidth;
  const left = fitsRight ? x + OFFSET : Math.max(MARGIN, x - OFFSET - CARD_WIDTH);
  const top = Math.min(
    Math.max(MARGIN, y - CARD_HEIGHT / 2),
    window.innerHeight - CARD_HEIGHT - MARGIN
  );
  return { left, top };
}

export default function CardHover({
  imageUrl,
  children,
}: {
  imageUrl: string | null;
  children: ReactNode;
}) {
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);

  if (!imageUrl) return <>{children}</>;

  return (
    <span
      className="vdl-hover-name"
      tabIndex={0}
      onMouseEnter={(event) => setPosition(place(event.clientX, event.clientY))}
      onMouseMove={(event) => setPosition(place(event.clientX, event.clientY))}
      onMouseLeave={() => setPosition(null)}
      onFocus={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        setPosition(place(rect.right, rect.top + rect.height / 2));
      }}
      onBlur={() => setPosition(null)}
    >
      {children}
      {position && (
        <span className="vdl-hover-card" role="tooltip" style={position}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageUrl} alt="" referrerPolicy="no-referrer" />
        </span>
      )}
    </span>
  );
}