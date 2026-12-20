// Empty catalog scaffold. The sync script builds the tree from supplied CSV
// files and src/catalog.overrides.ts. See the package README.

import type { AnimationCatalogEntry } from "./types";

/** Stable branches for looking up animations by logical name and domain. */
export const Animations = {
  combat: { melee: {} as Readonly<Record<string, AnimationCatalogEntry>> },
  cast: {} as Readonly<Record<string, AnimationCatalogEntry>>,
  movement: {} as Readonly<Record<string, AnimationCatalogEntry>>,
  emote: {} as Readonly<Record<string, AnimationCatalogEntry>>,
  npc: {} as Readonly<Record<string, AnimationCatalogEntry>>,
  ability: {
    blood: {} as Readonly<Record<string, AnimationCatalogEntry>>,
    decay: {} as Readonly<Record<string, AnimationCatalogEntry>>,
    spirit: {} as Readonly<Record<string, AnimationCatalogEntry>>,
    robotic: {} as Readonly<Record<string, AnimationCatalogEntry>>,
    fateless: {} as Readonly<Record<string, AnimationCatalogEntry>>,
    shared: {} as Readonly<Record<string, AnimationCatalogEntry>>,
  },
  transformation: {} as Readonly<Record<string, AnimationCatalogEntry>>,
  beam: {} as Readonly<Record<string, AnimationCatalogEntry>>,
  ki: {} as Readonly<Record<string, AnimationCatalogEntry>>,
  /** Quarantined scratch animations. CI lint forbids imports of `_scratch.*` from outside this package. */
  _scratch: {} as Readonly<Record<string, AnimationCatalogEntry>>,
} as const;
