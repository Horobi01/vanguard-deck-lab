import Link from "next/link";
import { requireAdmin } from "@/lib/session";
import CreateUserForm from "./create-user-form";

export const instant = false;

export default async function AdminPage() {
  await requireAdmin();

  return (
    <>
      <div className="vdl-head">
        <h1>Amministrazione</h1>
      </div>
      <div className="vdl-adm">
        <section className="vdl-adm-section">
          <h2 className="vdl-section-title">Crea utente</h2>
          <CreateUserForm />
        </section>
        <section className="vdl-adm-section">
          <h2 className="vdl-section-title">Card Database Sync</h2>
          <p className="vdl-adm-text">
            Aggiorna il catalogo con le carte nuove di un&apos;espansione del sito ufficiale o di un
            file CSV/JSON. Le carte già presenti non vengono mai modificate.
          </p>
          <Link href="/admin/card-sync" className="vdl-quiet-button">
            Apri Card Database Sync
          </Link>
        </section>
      </div>
    </>
  );
}