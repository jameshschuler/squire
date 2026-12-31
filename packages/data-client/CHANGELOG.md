# Changelog

## 0.0.7

Types regenerated from the API's latest spec.

- `client.jobBoards.search({ faction })` filters job boards by faction.
- Every requirement can have an `anyOfGroup` number. Requirements in the same list with the same number are alternatives: only one of them has to be met. The ones without it must all be met.
- A new activity, `peat_cutting`, and a new location, `sunless_swamp`, in the search filters.

## 0.0.6

Types regenerated from the API's latest spec.

- `UnlockedRequirement` is now a real requirement type with the `{ data: "<item id>" }` payload the API sends, and a recipe's `visibilityRequirements` are typed as `UnlockedRequirement[]`. This replaces the wrong `unlocked` type that 0.0.5 filed under total steps.
- Achievement details now type their `requirements`, as the new `AchievementsRequirement` union.
- 12 more new requirement types: crafting type, earned wealth, gear slot equipped, have item stack, item quality equipped, items with keyword crafted, minimum skill level, overencumbered, pet amount, pets hatched, stacks in bank and work efficiency at.
- Buildings, factions, locations and services have a `smallIcon`, sized to sit inline with text. Factions can also have a `realmIcon`, pets an `icon` and rewards an optional `icon`.
- History data requirements can name `keywords` and `identifiers`. Items gained requirements can name `items`, `tag` or `quality`, so `keywords` is now optional.
- Stats no longer have a `keyword`.
- The items search `keywords` filter renamed `fishing` to `search_fishing` and `snowy` to `search_snowy`, and added `search_food`, `search_beverage` and `search_memosphere`.

## 0.0.5

Types regenerated from the API's latest spec.

- Items can now be blueprints: `type: "blueprint"` on item details and on the items search filter, and a new `blueprint` keyword. A blueprint unlocks a recipe.
- A new activity, `thicket_clearing`, in the location search's `activityList` filter.
- Effects that swap items can name a `keyword`.
- The spec adds an `unlocked` requirement type but files it under total steps, so it's typed with a `steps` payload. The API actually sends `{ data: "<item id>" }` (the blueprint), and only in a recipe's `visibilityRequirements`, which the spec doesn't allow it in yet.

## 0.0.4

Types regenerated from the API's latest spec.

- Service ids lost their `_basic` and `_advanced` suffixes, so the `serviceList` filter on location search takes the new ids (`alight_kitchen`, `cursed_forge`, …). The tier is still on each service's `tier`.
- Title search's `color` filter takes 15 new colors, such as `walker_yellow`, `supporter_yellow` and `orange`.
- A title's requirements can now be collectibles owned or an item anywhere.

## 0.0.3

Types regenerated from the API's latest spec.

- `client.titles` for the new titles resource, with `list()`, `get(id)`, `loadAll()` and `search(filters)` (by `color`, `type`, `hidden` and `isDefault`).
- Eight new requirement types: closed beta tester, supporter tiers and history, Ironfoot, items gained and total steps.
- The `ItemQuality` type now includes `null`, since an item's quality and each quality tier's quality can be `null`. Code that uses `ItemQuality` as a real quality (for example `Record<ItemQuality, string>`) needs `NonNullable<ItemQuality>`.
- A requirement's `name` is now optional.
- Job board details no longer type their `jobs`. The spec moved this week's jobs to new `/jobs/` endpoints, which the client doesn't wrap yet; their types (`JobsWeek`, `Job`) are exported.

## 0.0.2

- `client.items.ids(ids, to)` converts item ids to the game's internal ids (used in gear-set codes) and back, through `POST /items/ids`. The endpoint isn't in the API's OpenAPI spec yet, so its types are written by hand.

## 0.0.1

First release.

- A client for every resource in the WalkScape Data API, one namespace each: `client.items`, `client.recipes`, `client.lootTables` and the other 21. Each has `list()`, `get(id)` and `loadAll()`, plus `search(filters)` where the API has filters.
- Types for every response and search filter, generated from the API's OpenAPI spec.
- `loadAll()` loads a whole resource in a few requests, using bulk searches and then fetching anything they missed.
- `version()`, `health()`, `maps()`, `map(name)`, `icon(path)` and `icons(paths)`.
- JSON responses are cached by ETag, and rate-limited (429) and server (5xx) responses are retried.
