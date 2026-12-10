"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBars, faXmark } from "@fortawesome/free-solid-svg-icons";
import { authClient } from "@/lib/auth-client";

const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/cards", label: "Card Database" },
  { href: "/decks", label: "I miei Deck" },
  { href: "/proxy-maker", label: "Proxy Maker" },
  { href: "/analytics", label: "Deck Analytics" },
  { href: "/test-hand", label: "Test Hand" },
  { href: "/matchups", label: "Matchups" },
  { href: "/friends", label: "Amici" },
  { href: "/settings", label: "Impostazioni" },
];

const adminLink = { href: "/admin", label: "Amministrazione" };

export default function Sidebar({
  userName,
  isAdmin,
}: {
  userName: string | null;
  isAdmin: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const items = isAdmin ? [...links, adminLink] : links;

  async function handleSignOut() {
    setOpen(false);
    await authClient.signOut();
    router.push("/cards");
    router.refresh();
  }

  return (
    <aside className="vdl-side">
      <div className="vdl-side-bar">
        <div className="vdl-brand">
          Vanguard <span>Deck Lab</span>
        </div>
        <button
          type="button"
          className="vdl-menu-btn"
          aria-label={open ? "Chiudi menu" : "Apri menu"}
          aria-expanded={open}
          aria-controls="vdl-menu"
          onClick={() => setOpen((value) => !value)}
        >
          <FontAwesomeIcon icon={open ? faXmark : faBars} />
        </button>
      </div>

      <div id="vdl-menu" className="vdl-menu" data-open={open}>
        <nav className="vdl-nav">
          {items.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              aria-current={pathname.startsWith(link.href) ? "page" : undefined}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="vdl-user">
          {userName ? (
            <>
              <span className="vdl-user-name">{userName}</span>
              <button
                type="button"
                onClick={handleSignOut}
                className="vdl-link-btn"
              >
                Esci
              </button>
            </>
          ) : (
            <Link
              href="/login"
              onClick={() => setOpen(false)}
              className="vdl-link-btn"
            >
              Accedi
            </Link>
          )}
        </div>
      </div>
    </aside>
  );
}