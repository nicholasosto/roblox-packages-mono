# Add a roblox-ts library

Start from the [package list](../../AGENTS.md#current-packages). If a library
already owns the behavior, consider extending its API. For a new library,
write down the smallest useful export, its inputs and one failure case.
Keep game-specific rules in the caller. The [Studio plugin](../../packages/studio-telemetry/package.json)
uses a separate model build.

## 1. Create a minimal library

Run the examples from the repository root in a POSIX shell. Replace
`example-library` throughout with a new kebab-case name. The script
stops if the directory exists. It reuses the
[logger build scripts and compiler dependencies](../../packages/logger/package.json)
and [strict compiler settings](../../packages/logger/tsconfig.json).

```sh
node <<'NODE'
const fs = require("node:fs")
const name = "example-library"
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) throw new Error("Invalid name")
const dir = "packages/" + name
const { scripts, devDependencies } = require("./packages/logger/package.json")
delete devDependencies["@rbxts/services"]
const manifest = {
  name: "@trembus/" + name,
  version: "0.1.0",
  description: "Example roblox-ts library",
  main: "out/init.luau",
  types: "out/index.d.ts",
  files: ["out/**/*.luau", "out/**/*.d.ts"],
  scripts,
  devDependencies
}
fs.mkdirSync(dir)
fs.mkdirSync(dir + "/src")
fs.copyFileSync("packages/logger/tsconfig.json", dir + "/tsconfig.json")
fs.writeFileSync(dir + "/package.json", JSON.stringify(manifest, null, 2) + "\n")
fs.writeFileSync(dir + "/src/index.ts", "export function isPositive(n: number) { return n > 0; }\n")
NODE
```

Replace the example export and description. Review the version, license
and dependencies. The example includes only Luau modules and declarations
in the package output. Add any required runtime assets explicitly.

## 2. Choose dependencies

| Need | How to declare it |
| --- | --- |
| The caller provides a shared dependency | Add a compatible peer range and a development dependency for compilation. For a workspace peer, see how [audio](../../packages/audio/package.json) uses `workspace:*` for local development and includes `node_modules/@trembus` in [typeRoots](../../packages/audio/tsconfig.json). |
| An integration is optional | Mark the peer optional in `peerDependenciesMeta`, as in [stats](../../packages/stats/package.json). Test loading with and without it. An unconditional runtime import still requires the module. |
| The library supplies a runtime dependency | Use `dependencies`. See the declaration for `@rbxts/t` in [rig-spawner](../../packages/rig-spawner/package.json). |
| The library renders React JSX | Match the React peer and development versions in [rbx-ui](../../packages/rbx-ui/package.json) and review its [JSX settings](../../packages/rbx-ui/tsconfig.json). |

## 3. Build and inspect the package

The first install updates the root lockfile for the new package. Review its
diff before committing. The build includes workspace dependencies. The
last command previews the archive locally.

```sh
pnpm install --no-frozen-lockfile --ignore-scripts
pnpm --filter '@trembus/example-library...' -r build
(cd packages/example-library && npm pack --dry-run --ignore-scripts --offline)
```

Check that both `main` and `types` exist in fresh output and appear in the
file list. Look for omitted modules, compiler metadata such as
`tsconfig.tsbuildinfo`, and unintended files. Run focused tests for the
public API. For the example above, check positive, zero and negative inputs.

The current compiler emits `out/init.luau` for the runtime and
`out/index.d.ts` for declarations. A folder mount can work even when the
declared entry file is missing. Before release, install the packed archive
and its required peers in a clean consumer outside the workspace. From
that consumer, check the installed paths without executing Luau in Node.

```sh
node <<'NODE'
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const name = "@trembus/example-library"
const dir = path.dirname(require.resolve(name + "/package.json"))
const pkg = require(path.join(dir, "package.json"))
assert.equal(require.resolve(name), path.join(dir, pkg.main))
for (const entry of [pkg.main, pkg.types]) {
  assert.ok(fs.statSync(path.join(dir, entry)).isFile(), entry)
}
NODE
```

Import a value from the package by name and use it in a roblox-ts build.
Repeat with and without any optional peer.

## 4. Check a local consumer

For an integration check, point the consumer's `link:` dependency at the
library directory relative to the consumer manifest. Refresh its lockfile
and rebuild the library after each source change. Check the installed link
and the versions of any required peers.

Mount the compiled `out` directory in Rojo. Compare the emitted import path
with the generated instance tree. If the import expects a package folder
with an `out` child, see [this project mapping](../../packages/rbx-ui/default.project.json).
A direct mount produces a different path. In Studio, load the module and
exercise the public API. Report which checks ran and which remain untested.

## 5. Review the source change

Add the new directory and package name to the
[roster](../../AGENTS.md#current-packages). Check that each manifest has
one matching row and that package names are unique.

```sh
node <<'NODE'
const fs = require("node:fs")
const assert = require("node:assert/strict")
const packages = fs.readdirSync("packages")
  .filter(dir => fs.existsSync("packages/" + dir + "/package.json"))
  .map(dir => [dir, require("./packages/" + dir + "/package.json").name])
const roster = fs.readFileSync("AGENTS.md", "utf8").split("## Current Packages\n")[1]
const rows = roster.split("\n").filter(line => line.startsWith("| `"))
  .map(line => [line.split("`")[1], line.split("`")[3]])
assert.equal(new Set(packages.map(([, name]) => name)).size, packages.length)
assert.deepEqual(rows.sort(), packages.sort())
console.log(rows.length, "package rows verified")
NODE
```

Review source, tests, configuration, the lockfile and the roster together.
Keep [ignored outputs](../../.gitignore) out of Git. Repeat the build in a
clean checkout with `pnpm install --frozen-lockfile --ignore-scripts` in
place of the install command above. Publication is a separate step requiring
review of the exact revision, package name, version, registry and visibility.
