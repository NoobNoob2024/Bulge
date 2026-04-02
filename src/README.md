# Source Layout

The canonical source-tree constitution is tracked in:

- `src/source-layout.json`
- `docs/concepts/source-layout.md`

Bulge now treats these five layer roots as the authoritative top-level shape:

- `src/core`
- `src/function`
- `src/expansion`
- `src/gnu-auto`
- `src/gnu-interact`

Physically collapsed cross-cutting roots now live under `src/core`:

- `src/core/shared`
- `src/core/routing`
- `src/core/types`

Historical top-level directories are still present where a full physical move would
be disproportionately disruptive, but each one is now explicitly assigned to a
layer owner and a target home in `src/source-layout.json`.
