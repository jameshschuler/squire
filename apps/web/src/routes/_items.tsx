import { Outlet, createFileRoute } from "@tanstack/react-router";
import { PageSwitch } from "@/components/shared/PageSwitch";
import { ITEM_PAGES } from "@/lib/layout";

export const Route = createFileRoute("/_items")({
  component: ItemsLayout,
});

function ItemsLayout() {
  return (
    <>
      <PageSwitch label="Item type" pages={ITEM_PAGES} />
      <Outlet />
    </>
  );
}
