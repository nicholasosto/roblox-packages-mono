import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const master = [
  "id,kind,actual_kind,tglName,description",
  '101,Animation,,ANI_NPC_Chase_FNL,"A, B"',
  "102,,Animation,ANI_MOV_Jump_BLK,Jump",
  "103,Animation,,ANI_EMO_Wave_FNL,Wave",
  "104,Animation,,ANI_EMO_Old_BLK,Retired",
  "105,Model,,,Prop",
  "106,Animation,,ANI_CMB_Swing_BLK,Swing",
].join("\r\n");
const ledger = [
  "assetId,length,looped,rigUsed,visualVerdict",
  "101,1.25,true,R6,works",
  "102,0.5,false,R15,broken",
  "106,0.25,false,R15,unverified",
].join("\n");
const mappings = {
  101: { logicalName: "npc.chase", sub: "NPC", priority: "Movement", tags: ["run"] },
  102: { logicalName: "movement.jump", sub: "MOV" },
  103: { logicalName: "emote.wave", sub: "EMO" },
  106: { logicalName: "combat.melee.swing", sub: "CMB" },
};

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "catalog test "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const pkg = join(root, "package");
  mkdirSync(join(pkg, "src"), { recursive: true });
  // Exercise Node's module detection in the same package context as the CLI.
  cpSync(new URL("../package.json", import.meta.url), join(pkg, "package.json"));
  for (const name of ["catalog-inputs", "sync-from-sources", "validate-catalog"]) {
    cpSync(new URL("./" + name + ".ts", import.meta.url), join(pkg, "scripts", name + ".ts"));
  }
  const catalog = join(pkg, "src", "catalog.ts");
  const put = (file, value) => writeFileSync(join(root, file), value);
  const map = (data, ignored = ["104"]) => put("package/src/catalog.overrides.ts",
    "export const overrides = " + JSON.stringify(data) + ";\nexport const IGNORE_LIST = " + JSON.stringify(ignored) + ";\n");
  const read = () => readFileSync(catalog, "utf8");
  const run = (name, args, code = 0) => {
    const result = spawnSync(process.execPath, [join(pkg, "scripts", name + ".ts"), ...args],
      { cwd: root, encoding: "utf8" });
    const log = result.stdout + result.stderr;
    assert.equal(result.status, code, log);
    assert.ok(!log.includes(root), "Unexpected local path in output");
    return log;
  };
  put("master file.csv", master);
  put("ledger.csv", ledger);
  map(mappings);
  writeFileSync(catalog, "export const Animations = {};\n");
  const args = ["--master", "master file.csv"];
  const sync = (extra = [], code = 0) => run("sync-from-sources", [...args, ...extra], code);
  const validate = (code = 0) => run("validate-catalog", args, code);
  return { catalog, read, run, put, map, sync, validate };
}

test("sync joins both animation columns, ignores retired IDs and emits repeatable data", t => {
  const f = fixture(t);
  const before = f.read();
  const args = ["--ledger", "ledger.csv"];
  assert.match(f.sync([...args, "--dry-run"]), /Would write 4/);
  assert.equal(f.read(), before);
  f.sync(args);
  const generated = f.read();
  f.sync(args);
  assert.equal(f.read(), generated);
  const { Animations: tree } = createRequire(import.meta.url)(f.catalog);
  assert.deepEqual(tree.npc.chase, {
    logicalName: "npc.chase", assetId: "rbxassetid://101", tglName: "ANI_NPC_Chase_FNL",
    cat: "ANI", sub: "NPC", domain: "shared", compatibleRigs: ["R6"], lengthSec: 1.25,
    priority: "Movement", looped: true, status: "READY", tags: ["run"],
  });
  assert.equal(tree.movement.jump.status, "BLOCKED");
  assert.equal(tree.emote.wave.status, "PLACEHOLDER");
  assert.equal(tree.combat.melee.swing.status, "PLACEHOLDER");
  assert.ok(!generated.includes("rbxassetid://104") && !generated.includes("rbxassetid://105"));
  assert.match(f.validate(), /Entries: 4/);
});

test("ledger is optional and an override can supply the upload name", t => {
  const f = fixture(t);
  f.put("master file.csv", "id,actual_kind\n101,Animation");
  f.map({101: { ...mappings[101], tglName: "ANI_NPC_Chase_FNL" }});
  f.sync();
  assert.match(f.read(), /"status": "PLACEHOLDER"/);
  f.validate();
});

test("invalid input and empty selections never erase the previous catalog", t => {
  const f = fixture(t);
  f.sync();
  const previous = f.read();
  assert.match(f.run("sync-from-sources", [], 1), /--master/);
  assert.match(f.run("validate-catalog", [], 1), /--master/);
  assert.match(f.run("validate-catalog", ["--master", "absent"], 1), /Cannot read master/);
  assert.match(f.run("sync-from-sources", ["--master", "absent"], 1), /Cannot read master/);
  assert.match(f.sync(["--ledger", "absent"], 1), /Cannot read ledger/);
  f.put("ledger.csv", ledger.replace("1.25", "bad"));
  assert.match(f.sync(["--ledger", "ledger.csv"], 1), /Invalid ledger/);
  f.put("ledger.csv", ledger.replace("R6", "fixture/unknown-rig"));
  const error = f.sync(["--ledger", "ledger.csv"], 1);
  assert.match(error, /Unknown rig/);
  assert.doesNotMatch(error, /unknown-rig/);
  assert.equal(f.read(), previous);
  for (const bad of ["", "id,name\n1,first", "id,kind\n1,Model", "id,kind\n1,Animation",
                     "id,kind\n101,Animation", 'id,kind\n101,"Animation', master + "\n101,Animation,,,"]) {
    f.put("master file.csv", bad);
    f.sync([], 1);
    assert.equal(f.read(), previous);
  }
  f.put("master file.csv", master);
  f.map({ ...mappings, 102: mappings[101] });
  assert.match(f.sync([], 1), /overlapping/);
  f.map({ ...mappings, 101: { ...mappings[101], logicalName: "npc.logicalName" } });
  assert.match(f.sync([], 1), /Invalid logical name/);
  assert.equal(f.read(), previous);
});

test("validation rejects a missing entry, an unknown ID, an invalid name and a moved entry", t => {
  const f = fixture(t);
  assert.match(f.validate(1), /missing from the catalog/);
  f.sync();
  const original = f.read();
  for (const [before, after, reason] of [
    ["rbxassetid://101", "rbxassetid://999", /no matching master/],
    ["ANI_NPC_Chase_FNL", "invalid", /Invalid tglName/],
    ["npc.chase", "npc.idle", /does not match/],
  ]) {
    f.put("package/src/catalog.ts", original.replace(before, after));
    assert.match(f.validate(1), reason);
  }
});

test("a missing mapping cannot replace a populated catalog with a partial one", t => {
  const f = fixture(t);
  f.sync();
  const previous = f.read();
  const remaining = { ...mappings };
  delete remaining[106];
  f.map(remaining);
  f.sync([], 1);
  assert.equal(f.read(), previous);
  f.sync(["--dry-run"], 1);
  f.validate(1);
  assert.equal(f.read(), previous);
});

test("a truncated master cannot drop an active entry even when all remaining IDs are mapped", t => {
  const f = fixture(t);
  f.sync();
  const previous = f.read();
  f.put("master file.csv", master.slice(0, master.lastIndexOf("\r\n")));
  f.sync([], 1);
  assert.equal(f.read(), previous);
  f.sync(["--dry-run"], 1);
  assert.equal(f.read(), previous);
  // The checked-in catalog is the last safeguard if the mapping vanishes too.
  const remaining = { ...mappings };
  delete remaining[106];
  f.map(remaining);
  f.sync([], 1);
  assert.equal(f.read(), previous);
  f.map(remaining, ["104", "106"]);
  f.sync();
  assert.ok(!f.read().includes("rbxassetid://106"));
  f.validate();
});

test("a first sync also rejects a master missing an active mapped ID", t => {
  const f = fixture(t);
  const empty = f.read();
  f.put("master file.csv", master.slice(0, master.lastIndexOf("\r\n")));
  f.sync([], 1);
  assert.equal(f.read(), empty);
  f.map(mappings, ["104", "106"]);
  f.sync();
  f.validate();
  f.map(mappings);
  f.validate(1);
});

test("a broken catalog or retirement list cannot be silently replaced", t => {
  const f = fixture(t);
  f.sync();
  const previous = f.read();
  f.map(mappings, ["104", 106]);
  f.sync([], 1);
  assert.equal(f.read(), previous);
  f.map(mappings);
  const broken = previous.slice(0, previous.indexOf("{") + 1);
  f.put("package/src/catalog.ts", broken);
  assert.match(f.sync([], 1), /Cannot load src\/catalog/);
  f.validate(1);
  assert.equal(f.read(), broken);
});

test("explicit retirement invalidates the old tree and permits removal despite an existing mapping", t => {
  const f = fixture(t);
  f.sync();
  assert.ok(f.read().includes("rbxassetid://106"));
  f.map(mappings, ["104", "106"]);
  f.validate(1);
  const before = f.read();
  assert.match(f.sync(["--dry-run"]), /Explicit retirements: 1/);
  assert.equal(f.read(), before);
  f.sync();
  assert.ok(!f.read().includes("rbxassetid://106"));
  f.validate();
});

test("notes containing __ignore neither retire an animation nor excuse its absence", t => {
  const f = fixture(t);
  f.map(mappings, ["104", "106"]);
  f.sync();
  f.map({ ...mappings, 106: { ...mappings[106], notes: "Do not use __ignore on this entry." } });
  f.validate(1);
  f.sync();
  assert.ok(f.read().includes("rbxassetid://106"));
  f.validate();
});

test("validation rejects swapped asset IDs even when every ID is present once", t => {
  const f = fixture(t);
  f.sync();
  const swapped = f.read().replace(/rbxassetid:\/\/(101|102)/g,
    (_, id) => "rbxassetid://" + (id === "101" ? "102" : "101"));
  f.put("package/src/catalog.ts", swapped);
  f.validate(1);
});

test("validation follows the current logical path and effective upload name", t => {
  const f = fixture(t);
  f.sync();
  f.map({ ...mappings, 101: { ...mappings[101], logicalName: "npc.pursue" } });
  f.validate(1);
  f.map(mappings);
  f.put("master file.csv", master.replace("ANI_NPC_Chase_FNL", "ANI_NPC_Pursue_FNL"));
  f.validate(1);
  f.map({ ...mappings, 101: { ...mappings[101], tglName: "ANI_NPC_Chase_FNL" } });
  f.validate();
  f.map({ ...mappings, 101: { ...mappings[101], tglName: "ANI_NPC_Hunt_BLK" } });
  f.validate(1);
});
