import { Link } from "@tanstack/react-router";
import { IconTile } from "@/components/shared/IconTile";
import { Section } from "@/components/shared/Section";
import { collectionProgress, type CollectibleEntry } from "@/lib/collectibles";

export function CharacterCollectibles({ collection }: { collection: CollectibleEntry[] }) {
  const found = collection.filter((entry) => entry.owned).length;

  return (
    <Section title={`Collectibles · ${collectionProgress(found, collection.length)}`}>
      <ul aria-label="Collectibles" className="grid grid-cols-6 gap-2 sm:grid-cols-8">
        {collection.map(({ item, owned }) => (
          <li key={item.id}>
            <Link
              to="/items/$itemId"
              params={{ itemId: item.id }}
              aria-label={owned ? item.name : `${item.name}, not found yet`}
              title={item.name}
              className="block rounded-md outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <IconTile icon={item.icon} iconSize={36} missing={!owned} />
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}
