# Animation catalog tools

Use Node from the [workspace manifest](../../package.json). The scripts use
Node's built-in TypeScript support. Building the library does not require
CSV files or run either script.

## Try the checks

From the workspace root, run the tests without any asset files.

```sh
pnpm --filter @trembus/animation-catalog run test:catalog
```

The tests create temporary files, exercise both tools and remove the
fixtures. They cover repeatable generation, dry runs, malformed inputs,
partial updates, retirement, swapped IDs and stale names.

## Supply your own inputs

Keep input files outside the checkout. Use absolute filenames when running
through pnpm. Relative paths start in the package directory. CSV files
use a header and one record per line. Quote fields containing commas and
double any embedded quotation marks.

- **Master CSV** requires a numeric `id` and a `kind` or `actual_kind`
  column. Either column can select an `Animation` row. Animation IDs must
  be unique. Provide the upload name in `tglName` or in the override.
  For example, `ANI_NPC_Chase_FNL` includes the subcategory, name and
  stage (`BLK` or `FNL`).
- **Optional ledger CSV** uses `assetId,length,looped,rigUsed,visualVerdict`.
  Supply one row per observed asset, a nonnegative duration in seconds,
  `true` or `false`, and a [supported rig](src/types.ts). A blank rig defaults
  to `R15`. Verdicts `works` and `broken` map to `READY` and `BLOCKED`.
  Other verdicts and missing observations yield `PLACEHOLDER`.
- **Mappings** live in [catalog.overrides.ts](src/catalog.overrides.ts).
  Assign each active ID a unique dotted logical name and subcategory.
  An override's `tglName` takes precedence over the CSV value. Use
  identifier segments for logical names. The keys
  `assetId` and `logicalName` identify entries and cannot be path segments.
- **Retirement** requires an explicit numeric string in `IGNORE_LIST`.
  The list takes priority over an existing mapping. Notes are descriptive
  only. To retire an entry, add its ID to the list, run a dry run and
  review the removal before regenerating. Keep the ID listed if the
  master or mappings still include it.

Keep private IDs and notes out of the source tree. Package archives omit
the compiled override tables, but the source and local builds still contain
them. Generated entries include their IDs, names, tags and notes.

## Preview, generate and validate

Set `MASTER` and `LEDGER` to your filenames. Omit the entire `--ledger`
option if you have no observations. Preview first.

```sh
pnpm --filter @trembus/animation-catalog run sync --master "$MASTER" --ledger "$LEDGER" --dry-run
```

Dry runs and writes require a master row for each active mapping and a
mapping for each active row. Both reject an empty result and refuse to
drop existing IDs unless they appear in `IGNORE_LIST`. If a check fails,
restore the complete inputs or review the mappings. A successful sync replaces
[src/catalog.ts](src/catalog.ts) in one rename. Omitting the ledger resets
observations to their defaults, including `PLACEHOLDER` status.

```sh
pnpm --filter @trembus/animation-catalog run sync --master "$MASTER" --ledger "$LEDGER"
pnpm --filter @trembus/animation-catalog run validate-catalog --master "$MASTER"
pnpm --filter @trembus/animation-catalog run build
git diff -- packages/animation-catalog/src/catalog.ts
```

Validation reads the catalog without regenerating it. It checks the
asset ID, logical path and effective upload name together. Duplicate,
missing, unknown and retired entries fail validation. Check ownership,
availability and playback separately in Roblox Studio.
