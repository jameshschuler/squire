# Gear optimizer

Given a player's gear, an activity, recipe or route to travel, and a ranked list of priorities ("Fastest, then Most chests"), this package picks the set of gear to wear. It also says how sure it is: either the set is proven best, or it is proven to be within some percentage of the best possible.

The web app runs the optimizer in a Web Worker (`apps/web/src/workers/gear-solver.worker.ts`), so a search never freezes the page. The API only builds `GearData` and serves it at `/api/gear`.

## The pieces

| File                                                      | What it does                                                                                                                                                          |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `build.ts`, `items.ts`, `pets.ts`, `foods.ts`, `types.ts` | Turn raw game data into `GearData`: every gear item with its stats per quality, pets per level, each food's normal and fine buff, and locations.                      |
| `profile.ts`                                              | Who is wearing the gear. `BEST_IN_GAME` owns every item at its best quality and is max level. A `character` profile owns what their export says and has their levels. |
| `steps.ts`                                                | The game's step formula.                                                                                                                                              |
| `goals.ts`                                                | The priorities, how a set is scored against them, and the margin math.                                                                                                |
| `candidates.ts`                                           | One owned item, boiled down to the numbers the search needs.                                                                                                          |
| `needs.ts`                                                | Gear the activity requires (a pickaxe, 3 diving gear items, a specific item), and whether the player owns enough of it.                                               |
| `pruning.ts`                                              | Drops items that can never be worth wearing, and the keyword ban rules.                                                                                               |
| `search.ts`                                               | The search for the best set for one location and one scoring pass.                                                                                                    |
| `free-slots.ts`                                           | Fills slots the search left empty with items that help other things.                                                                                                  |
| `optimizer.ts`                                            | Runs the whole thing: locations, passes, rounds, the time limit, and the final margin.                                                                                |
| `set-stats.ts`                                            | Display helpers: a set's stats added up, and bonuses tied to the location.                                                                                            |
| `slots.ts`                                                | Slot sizes (two rings, a tool count that grows with character level).                                                                                                 |
| `character.ts`                                            | Reads a player's character export: levels, owned items (and which they have fine), pets, and tool slots.                                                              |
| `game-data.ts`, `summaries.ts`, `text.ts`                 | The raw game data the API loads, and the item and location summaries shared with the recipe book.                                                                     |

## Steps per action

From `stepsPerAction` in `steps.ts`:

```
level bonus   = min(levels above the requirement, 20) × 1.25%
efficiency    = 1 + min(level bonus + gear work efficiency, max work efficiency − 1)   (at least 0.01)
steps         = ceil(max(work required / efficiency × (1 + steps %) + flat steps, 10))
average steps = steps / (1 + min(double action, 100%))
```

Two things follow from this and shape the whole search:

- Work efficiency past the max does nothing. The search tracks how much is still "useful" (`usefulEfficiency` in `optimizer.ts`) and caps work efficiency there when comparing sets. Some gear has a work efficiency penalty (guidebooks, spectral tools, the camel), and a penalty can pull a set back under the max, so the cap allows for the biggest penalties a set could wear. Without that, a set at 57% could be dropped for one at 51% when the max is 51%, even though a −10% tool later makes the 57% set the faster one.
- Double action caps at 100%, so anything past that is also ignored.

### Travelling

A route is split into 10 travel actions (`ROUTE_ACTIONS`), so a travel target's work is a tenth of the route's distance, with no max work efficiency. Travel is Agility, so Agility bonuses count, and so do bonuses "while travelling". Two things differ:

```
level bonus   = Agility level × 0.5%   (every level, uncapped, whatever the requirement)
route steps   = 10 × steps   (rounded per route)
```

A trip can chain several routes (the web app picks the one with the fewest base steps). Each route rounds its own steps per action, so a travel target lists each route's work in `legs`, and `steps` is their average. The trip's total is `steps × 10 × routes`.

One set is worn for the whole trip, so the optimizer treats it as one place with only the realms and location keywords every stop shares (`routeLocation` in `optimizer.ts`). A "while travelling in Jarvonia" bonus only counts when every stop is in Jarvonia.

## Scoring a set

A set's score is a list of numbers, one per priority, compared in order: the first number decides, and later numbers only break ties (`compareScores`). Higher is always better.

| Priority                               | Number                                                                                   |
| -------------------------------------- | ---------------------------------------------------------------------------------------- |
| Fastest                                | `−average steps`                                                                         |
| A per-step goal (items, chests, gems…) | `(1 + bonus) / average steps`, so faster sets get more of it per step                    |
| Most XP                                | the same, with bonus = `(base + flat) × (1 + percent) / base − 1`, as the game counts XP |
| Save materials                         | `(1 + double rewards) / (1 − no materials consumed)`: outputs per material spent         |
| Best quality                           | the quality outcome stat                                                                 |

Numbers are rounded to 9 significant digits before comparing, so floating-point noise never makes two equal sets look different.

The web app tops the user's priorities up to three with quiet tie-breakers from the activity's recommended ones (`tieBreakersFor` in `apps/web/src/lib/gear-targets.ts`). They're scored like any other priority but never show in the answer.

## Candidates

Each owned item becomes a `Candidate` for the current situation (activity, location, profile):

- `totals`: the stats it always gives here. Stats whose conditions don't hold (wrong skill, wrong location, too few collectibles…) are dropped.
- `setBonuses`: stats that depend on how many items from a keyword set are worn. These are only known once the whole set is chosen; `withSetBonuses` adds them up for a finished set.
- `best`: `totals` plus every helpful part of its set bonuses. This is what the item could give at most, and it's what makes the search's bounds safe.
- `worst`: `totals` plus every harmful part of its set bonuses, the least it could give. Pruning and dominance compare one item's `worst` with another's `best`. No set bonus in the game hurts today, so `worst` equals `totals`, but this keeps them safe if one ever does.

Goal stats (chest finding, bonus XP…) go into `goalStats`, in the order `goalStats(goals)` lists them.

## Required gear

Some activities can't be done without certain gear: a pickaxe, a pickaxe that takes Mining 50 to wear, 3 different diving gear items, or one specific item. The recipe book lists these as `gearNeeds`, and the target passes them in as `needs`.

- First, `canMeetNeed` checks whether the player owns enough different items for each need, counting only as many per slot as the slot holds. Needs they can't meet come back as `missingNeeds`, and the search ignores them, so the player still gets a set, and the answer names the gear they're missing.
- Each item that fills a need gets a hidden keyword (`need:0`, `need:1`…), and each need becomes a keyword group, like a set bonus's. That reuses what set pieces already get: pruning never drops them, dominance compares how many each partial set has (only up to the number the need requires, since extra pieces change nothing), and two copies of one item count once.
- A set that misses a need scores below every usable set (`unusable` in `bestSet`), and the greedy start begins with the best items that fill each need (`neededStart`), so the search always has a usable set to beat. Putting needed items in first can take a slot a better item needs (a candle hat instead of a mining hat), so there's a second start: the best set ignoring needs, with needed items added where places are still free (often spare tool slots). The better of the two wins.
- If no set can meet every need at once (their items ban each other, or need the same slot), `optimizeGear` searches again without the needs its set missed, within the same deadline, and adds them to `missingNeeds`.

## Pruning items

Before searching, `prune` drops items in each slot that other items in the same slot beat outright: at least as good on every stat that matters, no worse on bans, and in at least the same set groups. If a slot holds `n` items (rings hold 2), an item is dropped once `n` others beat it, because there would always be something better to wear.

## The search (`bestSet` in `search.ts`)

Trying every combination is far too slow (a tool slot alone can have hundreds of items for six places). Instead the search walks the slots one item at a time and keeps a list of **partial sets**. For each item it considers every partial set with and without that item.

Three things keep the list small:

1. **Bounds.** For each partial set, `bound` works out the best score it could still reach: its own `optimistic` stats plus the best possible stats from every item not looked at yet (`topSums` adds up the best values per stat on its own, as if one item could give the best of everything). If that bound can't beat the best full set found so far, the partial set is dropped. This never drops the best set, because the bound is never lower than the real final score.
2. **Dominance.** `frontier` drops a partial set when another one is at least as good in every way that matters: its guaranteed stats are at least the other's optimistic stats, it has used no more slots, its bans are a subset of the other's, and it is no worse for set bonuses (pieces past the most any bonus asks for don't count). This is safe for the same reason: anything the dropped set could become, the other could become too, at least as well. A set group with a "fewer than N pieces" bonus (`cappedSetGroups`) must match exactly, because more pieces can be worse there.
3. **A cap on how many partial sets are kept** (`maxStates`). When the list grows past it, the ones with the lowest bounds are cut. This, and stopping at the deadline, are the only steps that can lose the best set, so the search remembers the highest bound it ever drops: the **ceiling**. No set built from a dropped partial set can score above it.

Bans (two items that can't be worn together, like two hatchets) are stored as bits in a number (`banMasks`), so checking a clash or comparing two sets' bans is a single bitwise operation.

Before the main search, a **greedy** set (keep adding whichever item helps most) gives a starting best, so bounds start pruning right away. On the last pass, **swap repair** (`improveBySwaps`) tries swapping single items to fix small misses, and `withoutIdlePicks` removes items that add nothing.

## Proving the answer: the margin

When the search finishes, the best set found scores `found`, and every set it never fully looked at scores at most `ceiling`. So:

- If nothing was cut, or `ceiling ≤ found`, the set is the **proven best**.
- Otherwise the true best is at most `ceiling`, and the gap is `(ceiling − found) / |ceiling|` on the first priority where they differ. That's the margin. Earlier priorities that tie are proven.

The web app checks only the first priority (`checkedGoals: 1`). It doesn't show the margin to players; the search logs record it. Later priorities only break ties, and their bounds can be very loose: "no materials consumed" has no cap in the game, so the best case for Save materials assumes refunds near 100%. The search still optimizes every priority; it just doesn't claim a margin for the later ones.

`marginOf` computes this. `marginHolds` is the check used by the tests and the check script: it confirms a claimed margin is never smaller than the real gap to the true best.

## Running it all (`optimizeGear` in `optimizer.ts`)

1. **Locations.** An activity can happen in several places, and some gear only works in some of them. Locations whose gear bonuses would be identical are merged (`distinctLocations`); each remaining one gets its own plan (`planAt`): candidates, pruned slot groups, the scorer.
2. **Passes.** Priorities are searched one at a time: pass 1 scores only the first priority, pass 2 the first two, and so on. Each pass starts from the previous pass's set. The first pass also proves an upper limit for the first priority, and later passes clip their bounds to it (`firstGoalLimit`), so that proof carries over.
3. **Dropping locations.** Each pass runs across every remaining location before the next pass starts. After each pass, a location is dropped if even its ceiling can't match the leading location. It can't hold the answer.
4. **Rounds.** If the margin is above 1% (`CLOSE_ENOUGH`), the whole thing runs again with four times as many partial sets kept, until the count reaches 16,000. Each round's best set and tightest ceiling are kept (`tightest`).
5. **Time limit.** Everything shares one deadline (2 seconds by default). The search checks it at every item; when time is up, it stops, adds the bounds of every unfinished partial set to the ceiling, and returns what it has. The margin stays honest: it just ends up wider. Why 2 seconds: in a November 2026 timing run (Treasure hunt, Glacier foraging and Vegetable chopping, with and without a character, first priorities Fastest, Most items, Most chests and Most collectibles), the first priority's score at 1 second was the same as at 30 seconds in most runs and never more than 0.9% lower. Extra time only narrowed the margin. The second second is headroom for slower devices.
6. **Free slots.** `fillFreeSlots` puts owned items into empty slots when they add other bonuses (say, inventory space) without costing a step or lowering the score.

The result has the set, its stats and steps, the margin (`null` means proven best) and `searchMs`.

## How it's tested

- `apps/api/test/optimizer.test.ts` compares the search with brute force (every possible set) on hundreds of random gear pools, for several priority orders, with and without the cap, and with a deliberately tiny cap and no time so margins are wide. Every claimed margin must hold.
- `apps/web/scripts/check-gear-search.ts` (`pnpm --filter @squire/web check:gear-search`, with the API running) does the same against real game data: every activity and recipe, the best gear in the game and the sample character, compared with an uncapped search. It fails if any set beats the margin it was given.
