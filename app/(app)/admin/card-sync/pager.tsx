import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faAnglesLeft,
  faAnglesRight,
  faChevronLeft,
  faChevronRight,
  type IconDefinition,
} from "@fortawesome/free-solid-svg-icons";

function PagerButton({
  href,
  label,
  icon,
}: {
  href: string | null;
  label: string;
  icon: IconDefinition;
}) {
  if (!href) {
    return (
      <span aria-hidden="true" className="vdl-pager-btn vdl-pager-off">
        <FontAwesomeIcon icon={icon} />
      </span>
    );
  }
  return (
    <Link href={href} aria-label={label} title={label} className="vdl-pager-btn">
      <FontAwesomeIcon icon={icon} />
    </Link>
  );
}

export default function Pager({
  page,
  pageCount,
  hrefFor,
}: {
  page: number;
  pageCount: number;
  hrefFor: (page: number) => string;
}) {
  return (
    <div className="vdl-pager">
      <PagerButton href={page > 1 ? hrefFor(1) : null} label="Prima pagina" icon={faAnglesLeft} />
      <PagerButton
        href={page > 1 ? hrefFor(page - 1) : null}
        label="Pagina precedente"
        icon={faChevronLeft}
      />
      <span className="vdl-mono">
        Pagina {page} di {pageCount}
      </span>
      <PagerButton
        href={page < pageCount ? hrefFor(page + 1) : null}
        label="Pagina successiva"
        icon={faChevronRight}
      />
      <PagerButton
        href={page < pageCount ? hrefFor(pageCount) : null}
        label="Ultima pagina"
        icon={faAnglesRight}
      />
    </div>
  );
}