This is a Blood workspace: `bloodletter`, a slicer for 3D printing, as a library and as WebAssembly for a web page.
Run `blood guide` for syntax/laws, `blood guide std` for typed stdlib signatures, and `blood guide list` for all topics.

## Skills

Follow the `zen-of-projects` Skill (its "Blood Projects" section); this file records only project facts and exceptions. For the Blood language, follow the `blood` Skill; for design, domain modeling, effects and testing strategy, follow `zen-of-james`. They come from the MCP servers in `.mcp.json`. Read the relevant ones before working.

## MCP

`skills` and `blood-skill`, in `.mcp.json` (enabled in `.claude/settings.json`) and `.kiro/settings/mcp.json`. In Claude Code their tools may be deferred: load them with ToolSearch.

## Build and test

```bash
blood pkg fetch && blood check && blood lint && blood test
blood build webslicer --target wasm32-unknown-unknown --emit cdylib --release -o slicer.wasm
```

## Layout

- `bloodletter/`: `section.blood` (cutting), `fill.blood` (lines, gyroid), `plan.blood` (`bloodletter.Job`: paths of each layer, supports, advice), `plates.blood` (a model laid out on as few plates as the bed takes), `gcode.blood`, `settings.blood`.
- `webslicer/`: `slicer.js`, the page's worker, and the module it calls, built to `slicer.wasm`, which isn't committed.
- `flat` (polygons in whole micrometres), `stl` (`stl.Triangle` is what the slicer takes) and `solid` (the shapes in the tests, and only there) come from `jamesward/blood-solid`. `blood pkg update` takes its newest commit.

## Rules

- Every package keeps `caps: []`, and `webslicer` imports nothing.
- A mesh is untrusted: a bad one is refused with a message that says what to do, and never traps.
- Don't pass `if a { x } else { y }` as an argument when `x` and `y` are large: Blood copies them, which once made the slicer several times slower.
- The README's example has its test in `bloodletter/readme_tests.blood`.
- Keep `blood lint` free of findings.

## Hostile input

A mesh is whatever someone made it: the page slices files from anywhere, and a library caller may too. Keep:

- Every operation on outlines takes a `flat.Work` (the `_within` ones of `flat`): those without trap past `flat.WORK`. Cutting and supports (`prepare`), the layers of one `Memo`, and `advice` each get `bloodletter.WORK`, and each layer of them `LAYER` at most, which bounds the memory too. A job that runs out is refused as having too much detail.
- `bloodletter.prepare` refuses coordinates that aren't numbers, and caps the gyroid's grid (`GYROID_POINTS`).
- `bloodletter.plates` lays out at most 10,000 loose parts (`PARTS`).
- Allocations the page's script makes in the module are freed (`lent`), except after a trap: Blood then retires the instance, so `blood_free` would trap again, and the worker starts a new one.
- The G-code goes to the page a piece at a time (`bloodletter.Writer`, `slice_gcode`), so the module never holds it whole.

## Exceptions

What stays ours though Blood has something near it (checked against Blood 0.0.28):

- `plates.blood`'s `root`, a few lines of union-find, rather than `pkg/graph`'s `Components`: it joins parts while it sweeps their boxes, numbers each group by its first part, and keeps `bloodletter` free of another package.
- The slicer's plane geometry, rather than `pkg/math`'s `DVec2`: it works on `flat.Pt` in whole micrometres, and `DVec2` has no rotation for the fills' and bridges' `sin_cos` turns. The one overlap, the dot product of two moves' directions in `gcode.blood`'s `duration`, is one line and doesn't need `math` as a dependency of the library. The tests name `math.DVec3`, the corners of `solid.Solid.triangles`, so `math` is a test dependency.
- `tenths` (`plan.blood`) rounds a length for messages and the `;Z:` comment, which interpolate an `f64`; std has no rounding to decimal places that returns a number.

## Maintenance routine

`.factory/MAINTENANCE.md`, run by a scheduled routine.
