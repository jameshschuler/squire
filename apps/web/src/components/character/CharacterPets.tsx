import { Link } from "@tanstack/react-router";
import { IconTile } from "@/components/shared/IconTile";
import { Section } from "@/components/shared/Section";
import { collectionProgress } from "@/lib/collectibles";
import type { PetEntry } from "@/lib/pets";

export function CharacterPets({ pets }: { pets: PetEntry[] }) {
  const found = pets.filter((entry) => entry.level !== null).length;

  return (
    <Section title={`Pets · ${collectionProgress(found, pets.length)}`}>
      <ul aria-label="Pets" className="grid grid-cols-6 gap-2 sm:grid-cols-8">
        {pets.map(({ pet, level }) => (
          <li key={pet.id}>
            <Link
              to="/pets/$petId"
              params={{ petId: pet.id }}
              title={pet.name}
              className="block rounded-md outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <IconTile
                icon={pet.icon}
                iconSize={36}
                missing={level === null}
                corner={level === null ? null : `Lvl ${level}`}
              />
              <span className="sr-only">
                {level === null ? `${pet.name}, not found yet` : `${pet.name}, level ${level}`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}
