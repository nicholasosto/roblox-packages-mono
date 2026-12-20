#!/usr/bin/env node
// Validate the checked-in tree independently of the sync operation.
const { catalogEntries, fail, readInputs, validName } = require("./catalog-inputs.ts") as typeof import("./catalog-inputs.ts");
const { animations, byId, overrides, ignored } = readInputs(false);
const entries = catalogEntries();
let failures = 0;

function problem(message: string) {
  console.error(message);
  failures++;
}

for (const [id, { node, path }] of entries) {
  const row = byId.get(id);
  if (!row) {
    problem("Catalog entry has no matching master animation.");
    continue;
  }
  if (ignored.has(id)) {
    problem("Retired animation is still present in the catalog.");
    continue;
  }
  const mapping = overrides[id];
  if (!mapping?.logicalName) {
    problem("Catalog entry has no active mapping.");
    continue;
  }
  if (node.logicalName !== path || path !== mapping.logicalName) {
    problem("Logical name does not match the catalog path and current mapping.");
  }
  if (typeof node.tglName !== "string" || !validName.test(node.tglName) ||
      node.tglName !== (mapping.tglName ?? row.tglName)) {
    problem("Invalid tglName or mismatch with the current upload name.");
  }
}

for (const { id } of animations) {
  if (!entries.has(id) && !ignored.has(id)) {
    problem("Master animation is missing from the catalog and IGNORE_LIST.");
  }
}
if (failures) fail(failures + " catalog validation failure(s).");
console.log("Catalog valid. Entries:", entries.size, "Animation rows:", animations.length);
