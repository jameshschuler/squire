import { Link } from "@tanstack/react-router";
import type { RecipeView } from "@squire/api/recipe-book";
import { BackButton } from "@/components/layout/BackButton";
import { Badge } from "@/components/ui/badge";
import { FavoriteButton } from "@/components/shared/FavoriteButton";
import { GameIcon } from "@/components/shared/GameIcon";
import { formatSkillLevel } from "@/lib/format";
import { RecipeItemRow } from "./RecipeItemRow";
import { Section } from "@/components/shared/Section";
import { WorkBadges } from "@/components/shared/WorkBadges";
import { ServiceLocations } from "./ServiceLocations";

export function RecipeDetail({ recipe }: { recipe: RecipeView }) {
  return (
    <article className="space-y-6 pt-2">
      <BackButton />
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="flex items-center gap-3 text-2xl font-semibold">
            <GameIcon path={recipe.icon} size={48} />
            {recipe.name}
          </h1>
          <FavoriteButton kind="recipe" id={recipe.id} />
        </div>
        <div className="flex flex-wrap gap-2">
          {recipe.skills.map((skill) => (
            <Badge key={skill.id} variant="secondary">
              {formatSkillLevel(skill)}
            </Badge>
          ))}
          {recipe.service && <Badge variant="outline">{recipe.service.label}</Badge>}
          <WorkBadges workRequired={recipe.workRequired} maxWorkEfficiency={recipe.maxWorkEfficiency} />
        </div>
      </header>

      {recipe.blueprints.length > 0 && (
        <Section title="Unlocked by">
          {recipe.blueprints.map((blueprint) => (
            <Link
              key={blueprint.id}
              to="/items/$itemId"
              params={{ itemId: blueprint.id }}
              className="flex items-center gap-3 py-2"
            >
              <GameIcon path={blueprint.icon} />
              <span className="font-medium">{blueprint.name}</span>
            </Link>
          ))}
        </Section>
      )}

      <Section title="Materials">
        {recipe.materials.map((options, index) => (
          <div key={index} className="border-b last:border-b-0">
            {options.map((item, position) => (
              <div key={item.id}>
                {position > 0 && <p className="pl-11 text-xs tracking-wide text-muted-foreground uppercase">or</p>}
                <RecipeItemRow item={item} />
              </div>
            ))}
          </div>
        ))}
      </Section>

      <Section title="Makes">
        {recipe.outputs.map((item) => (
          <RecipeItemRow key={item.id} item={item} />
        ))}
      </Section>

      {recipe.service && (
        <Section title="Where to craft">
          <ServiceLocations service={recipe.service} />
        </Section>
      )}
    </article>
  );
}
