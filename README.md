# Bloodletter

A slicer for 3D printing, written in [Blood](https://github.com/anomalyco/blood). It takes a mesh
(or an STL file) and answers with the G-code that prints it. It needs no access to anything, so it
runs as a library and as WebAssembly in a web page.

- Walls, solid shells, gyroid or straight infill, supports, and a brim or skirt.
- Walls of varying width fill gaps that are too narrow for another line.
- Advice before printing: what hangs in the air, and how much touches the bed.
- Print time, filament length and weight.

## Use it from Blood

```blood
Dep { name: "bloodletter", source: .Git { url: "https://github.com/jamesward/bloodletter", branch: "main", path: "bloodletter" }, caps: [] }
```

```blood
/// The G-code for an STL file.
pub fn readme.gcode(file: [u8]) -> str fails { stl.Error, bloodletter.Error } {
    let settings = bloodletter.Settings { layer: 0.2, infill: 0.15, supports: true }
    let print = bloodletter.plan(stl.decode(file)?, settings)?.print()
    print.gcode
}
```

`bloodletter.Settings` has every setting with its default. To plan layer by layer, for progress or
on several threads, use `bloodletter.prepare`, `Job.layer` and `Job.plan`.

## Use it in a web page

```bash
blood build webslicer --target wasm32-unknown-unknown --emit cdylib --release -o web/slicer.wasm
```

The module imports nothing. `web/slicer.js` is a worker that loads it from `/slicer.wasm` and shares
the layers among several workers. Its first lines say what to send it and what it answers.

## What's here

| Folder | |
| --- | --- |
| `bloodletter/` | The slicer |
| `webslicer/`, `web/` | The WebAssembly module and its worker |

Polygons, STL files and the solids in its tests come from
[blood-solid](https://github.com/jamesward/blood-solid), which is also the way to make a part in Blood.

## Limits

- It's new and hasn't driven a real printer. It writes Marlin's G-code and is tuned for a 0.4 mm
  nozzle only. Watch the first layers.

## Develop

```bash
blood pkg fetch && blood check && blood lint && blood test
```

Apache 2.0, see [LICENSE](LICENSE).
