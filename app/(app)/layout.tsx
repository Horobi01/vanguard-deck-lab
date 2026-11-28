import "./app.css";
import { Suspense } from "react";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { getOptionalUser, isAdminUser } from "@/lib/session";
import Sidebar from "./sidebar";

const sans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
});

async function SidebarWithUser() {
  const user = await getOptionalUser();
  return (
    <Sidebar
      userName={user?.name ?? null}
      isAdmin={user ? isAdminUser(user) : false}
    />
  );
}

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className={`${sans.variable} ${mono.variable} vdl`}>
      <Suspense
        fallback={
          <aside className="vdl-side">
            <div className="vdl-brand">
              Vanguard <span>Deck Lab</span>
            </div>
          </aside>
        }
      >
        <SidebarWithUser />
      </Suspense>
      <main className="vdl-main">
        <Suspense fallback={<p className="vdl-empty">Caricamento...</p>}>
          {children}
        </Suspense>
      </main>
    </div>
  );
}