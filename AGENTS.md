# Working on Roblox Packages Mono

This pnpm workspace contains roblox-ts libraries under the `@trembus`
scope and a Studio plugin. Start with `git status -sb` and preserve unrelated
changes. See [Adding a package](docs/sops/adding-a-package.md) for a new
library, dependency examples and checks before release.

## Build from source

Use the Node and pnpm versions in the [root manifest](package.json).
The [workspace file](pnpm-workspace.yaml) selects packages and the
[lockfile](pnpm-lock.yaml) records compiler and dependency versions.

Run from the repository root. The trailing `...` includes workspace
dependencies, so this example builds `logger` before `audio`.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm --filter '@trembus/audio...' -r build
```

Use `pnpm --filter @trembus/audio watch` to rebuild that library while editing.
Run `pnpm build` for the whole workspace. A build compiles the Studio
plugin but does not install it. Local links read generated files in
`packages/*/out/`. Running `pnpm clean` removes output across the workspace
and can interrupt linked projects.

## Review a change

- Keep each library focused. Use strict TypeScript and export the supported
  API through `src/index.ts`. Check the package manifest and generated
  declarations when changing an export.
- Keep game balance, service wiring, Flamework decorators and Rojo placement
  in the consuming project. Document what inputs the caller supplies and what
  happens on failure.
- Exercise the changed behavior, including an error or boundary case.
  List the checks run and any gaps. A successful compile alone does not
  demonstrate that an import resolves in Studio.
- Review the lockfile when dependencies change. Keep generated output and
  local settings out of commits. Use repository-relative links and generic
  examples that contributors can reproduce from this checkout.

## Current Packages

Each directory below is relative to `packages/`. Its `package.json` defines
the package name and scripts. The Studio plugin has its own model build.

| Directory | Package name | Purpose |
| --- | --- | --- |
| `animation-catalog` | `@trembus/animation-catalog` | Animation lookup and rig compatibility |
| `audio` | `@trembus/audio` | Sound pooling, volume and crossfades |
| `camera` | `@trembus/camera` | Camera modes, transitions and shake |
| `currency` | `@trembus/currency` | Wallets and currency transactions |
| `input-actions` | `@trembus/input-actions` | Input bindings and action contexts |
| `inventory-model` | `@trembus/inventory-model` | Backpack positions, moves and swaps |
| `logger` | `@trembus/logger` | Tagged logs and level filtering |
| `persistent-data` | `@trembus/persistent-data` | Player data storage via ProfileStore |
| `pets-and-mounts` | `@trembus/pets-and-mounts` | Summoning, following and riding |
| `rbx-ui` | `@trembus/rbx-ui` | React components and design tokens |
| `rig-spawner` | `@trembus/rig-spawner` | Character rig lookup and spawning |
| `slotable-items` | `@trembus/slotable-items` | Item slots, eligibility and loadouts |
| `slotable-items-dissolved` | `@trembus/slotable-items-dissolved` | Runtime item registry and slots |
| `stats` | `@trembus/stats` | Attributes, derived stats and resource pools |
| `status-effects` | `@trembus/status-effects` | Buffs, shields and damage modifiers |
| `studio-telemetry` | `@trembus/studio-telemetry` | Studio telemetry plugin |
| `timer` | `@trembus/timer` | Timer state, thresholds and formatting |
| `timer-ui` | `@trembus/timer-ui` | Timer display and visual effects |
