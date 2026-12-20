// Sync reads these mappings without modifying them. Only include metadata
// suitable for distribution. Tags and notes become part of the generated catalog.

import type { AnimSub, AnimationPriority, Domain } from "./types";

export interface AnimationOverride {
  readonly logicalName: string;
  readonly sub: AnimSub;
  readonly tglName?: string;
  readonly domain?: Domain;
  readonly priority?: AnimationPriority;
  readonly tags?: readonly string[];
  readonly notes?: string;
}

/**
 * Map from asset ID (numeric string, no `rbxassetid://` prefix) to overrides.
 */
export const overrides: Readonly<Record<string, AnimationOverride>> = {
  // "101": { logicalName: "npc.chase", sub: "NPC", priority: "Movement" },
};

/**
 * Asset IDs to ignore in catalog generation. Use sparingly — typically only for
 * animations that have been retired or replaced but still appear in the master CSV.
 */
export const IGNORE_LIST: readonly string[] = [];
