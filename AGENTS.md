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

- `bloodletter.sections` counts a layer's strip entries before `flat.resolve` (`ENTRIES`), as `flat.resolve` makes its strips. Check the count against `flat` when `blood-solid` moves.
- `bloodletter.prepare` refuses coordinates that aren't numbers, and caps the gyroid's grid (`GYROID_POINTS`).
- `bloodletter.plates` lays out at most 10,000 loose parts (`PARTS`).
- Allocations the page's script makes in the module are freed (`lent`).

Still open: the time and memory to cut and offset intricate outlines (in `flat`), and no cap on the size of the G-code.

## Maintenance routine

`.factory/MAINTENANCE.md`, run by a scheduled routine.
