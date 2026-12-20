import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { parseArgs } from "node:util";

type Row = Record<string, string>;

// Only these public RigCompat values may enter the generated module.
const rigs = new Set(["R6", "R15", "MCH_TankBot", "MCH_DroneBot", "MCH_Swarmer", "CRE_Skeleton"]);

export function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

// Use the same loader as the Node entry points. A failed import must not
// expose local filenames or turn a missing catalog into an empty one.
const load = createRequire(import.meta.url);
function sourceModule(name: "catalog" | "catalog.overrides") {
  try {
    return load("../src/" + name + ".ts");
  } catch {
    fail("Cannot load src/" + name + ".ts. Check the file and its syntax.");
  }
}

// One record per line. Preserve commas and doubled quotes in quoted fields.
function fields(line: string, label: string): string[] {
  const field = /(?:"((?:[^"]|"")*)"|([^",]*))(,|$)/y;
  const values: string[] = [];
  for (;;) {
    const match = field.exec(line);
    if (!match) fail(label + " contains a malformed CSV record.");
    values.push((match[1] ?? match[2]).replaceAll('""', '"').trim());
    if (!match[3]) return values;
  }
}

function csv(file: string, label: string, required: string[]): Row[] {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    fail("Cannot read " + label + " CSV. Check the supplied file.");
  }
  const [header, ...lines] = text.trim().split(/\r?\n/);
  const keys = fields(header, label);
  if (keys.includes("") || new Set(keys).size !== keys.length || required.some(k => !keys.includes(k))) {
    fail("Invalid " + label + " CSV header. Required columns: " + required.join(", "));
  }
  if (label === "master" && !keys.includes("kind") && !keys.includes("actual_kind")) {
    fail("Master CSV needs kind or actual_kind.");
  }
  return lines.filter(line => line.trim()).map(line => {
    const values = fields(line, label);
    if (values.length !== keys.length) fail("Wrong column count in " + label + " CSV.");
    return Object.fromEntries(keys.map((key, i) => [key, values[i]]));
  });
}

export function readInputs(sync: boolean) {
  const usage = "Supply --master <file>" + (sync ? " [--ledger <file>] [--dry-run]" : "");
  let options;
  try {
    options = parseArgs({
      options: {
        master: { type: "string" },
        ledger: { type: "string" },
        "dry-run": { type: "boolean" },
      },
    }).values;
  } catch {
    fail(usage);
  }
  const { master, ledger, "dry-run": dryRun } = options;
  if (!master || (!sync && (ledger !== undefined || dryRun))) fail(usage);
  const animations = csv(master, "master", ["id"])
    .filter(row => row.kind === "Animation" || row.actual_kind === "Animation");
  if (animations.length === 0) fail("Master CSV contains no animation rows.");
  const byId = new Map<string, Row>();
  for (const row of animations) {
    if (!/^\d+$/.test(row.id) || byId.has(row.id)) fail("Expected unique numeric animation IDs.");
    byId.set(row.id, row);
  }
  // Protect even a first sync, where there is no previous entry to compare.
  const { overrides, IGNORE_LIST } = sourceModule("catalog.overrides") as typeof import("../src/catalog.overrides.ts");
  if (!overrides || typeof overrides !== "object" || Array.isArray(overrides) ||
      !Array.isArray(IGNORE_LIST) || IGNORE_LIST.some(id => typeof id !== "string" || !/^\d+$/.test(id))) {
    fail("Expected a mapping table and an IGNORE_LIST of numeric strings.");
  }
  const ignored = new Set(IGNORE_LIST);
  for (const id of Object.keys(overrides)) {
    if (!ignored.has(id) && !byId.has(id)) {
      fail("Active mapping missing from master. Restore the full master or retire the ID in IGNORE_LIST.");
    }
  }

  const observations = new Map<string, Row>();
  if (ledger !== undefined) {
    for (const row of csv(ledger, "ledger", ["assetId", "length", "looped", "rigUsed", "visualVerdict"])) {
      if (!/^\d+$/.test(row.assetId) || observations.has(row.assetId)) fail("Expected unique numeric ledger IDs.");
      if (!row.length || !Number.isFinite(Number(row.length)) || Number(row.length) < 0 ||
          !["true", "false"].includes(row.looped)) fail("Invalid ledger duration or loop flag.");
      if (row.rigUsed && !rigs.has(row.rigUsed)) fail("Unknown rig in ledger.");
      observations.set(row.assetId, row);
    }
  }
  return { animations, byId, observations, dryRun, overrides, ignored };
}

export const validName = /^ANI_(CST|CMB|MOV|EMO|NPC|ABL|TRN|BEM|KI)_[A-Z][A-Za-z0-9]+_(BLK|FNL)$/;

export function checkSegment(key: string) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) || key in Object.prototype || key === "assetId" || key === "logicalName") {
    fail("Invalid logical name segment.");
  }
}

// Both commands inspect the actual on-disk tree, including entries absent
// from the new master. A malformed tree is unsafe to overwrite.
export function catalogEntries() {
  const entries = new Map<string, { path: string; node: Record<string, unknown> }>();
  function visit(value: unknown, path: string[]) {
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      fail("Expected a catalog branch or entry.");
    }
    const node = value as Record<string, unknown>;
    if (!Object.hasOwn(node, "assetId") && !Object.hasOwn(node, "logicalName")) {
      for (const [key, child] of Object.entries(node)) {
        checkSegment(key);
        visit(child, [...path, key]);
      }
      return;
    }
    const id = typeof node.assetId === "string" && /^rbxassetid:\/\/(\d+)$/.exec(node.assetId)?.[1];
    if (!id || path.length === 0) fail("Invalid catalog asset ID or location.");
    if (entries.has(id)) fail("Duplicate catalog asset ID.");
    entries.set(id, { path: path.join("."), node });
  }
  visit(sourceModule("catalog").Animations, []);
  return entries;
}
