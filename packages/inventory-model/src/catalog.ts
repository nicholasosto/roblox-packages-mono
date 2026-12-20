// ─── Inventory Model: Item Catalog ────────────────────────────────────────────
//
// Each game supplies its own catalog. Reconciliation checks membership to
// remove item IDs that no longer exist.

import type { ItemDefinition, ItemId, RgbTriple } from "./types";

export interface ItemCatalog {
  has(id: ItemId): boolean;
  /** Returns a defensive copy — callers cannot mutate the catalog through a read. */
  get(id: ItemId): ItemDefinition | undefined;
  ids(): ItemId[];
}

function cloneDefinition(definition: ItemDefinition): ItemDefinition {
  const color = definition.rarityColor;
  const rarityColor: RgbTriple = [color[0], color[1], color[2]];
  return {
    id: definition.id,
    name: definition.name,
    icon: definition.icon,
    rarity: definition.rarity,
    rarityColor,
  };
}

/**
 * Later entries win on duplicate IDs. Each read returns a defensive copy.
 */
export function createCatalog(definitions: readonly ItemDefinition[]): ItemCatalog {
  const byId = new Map<ItemId, ItemDefinition>();
  for (const definition of definitions) {
    byId.set(definition.id, cloneDefinition(definition));
  }

  return {
    has(id: ItemId): boolean {
      return byId.has(id);
    },
    get(id: ItemId): ItemDefinition | undefined {
      const found = byId.get(id);
      return found !== undefined ? cloneDefinition(found) : undefined;
    },
    ids(): ItemId[] {
      const result: ItemId[] = [];
      for (const [id] of byId) result.push(id);
      return result;
    },
  };
}

/** A catalog that accepts every non-empty id. Useful for tests and for games that
 *  validate item existence elsewhere. */
export function createPermissiveCatalog(): ItemCatalog {
  return {
    has(id: ItemId): boolean {
      return id !== "";
    },
    get(): ItemDefinition | undefined {
      return undefined;
    },
    ids(): ItemId[] {
      return [];
    },
  };
}
