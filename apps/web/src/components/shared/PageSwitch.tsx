import { Link } from "@tanstack/react-router";
import type { ListPage } from "@/lib/layout";

interface PageSwitchProps {
  label: string;
  pages: readonly { path: ListPage; label: string }[];
}

export function PageSwitch({ label, pages }: PageSwitchProps) {
  return (
    <nav aria-label={label} className="mt-3 grid auto-cols-fr grid-flow-col rounded-lg bg-muted p-1 text-sm">
      {pages.map(({ path, label: pageLabel }) => (
        <Link
          key={path}
          to={path}
          className="rounded-md py-1.5 text-center text-muted-foreground"
          activeProps={{ className: "bg-background font-medium text-foreground shadow-sm" }}
        >
          {pageLabel}
        </Link>
      ))}
    </nav>
  );
}
