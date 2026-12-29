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
on several threads, use `bloodletter.prepare`, `Job.layer` and `Job.plan`. `Plan.writer` and
`Plan.write` give the G-code a layer at a time, for a print too large to hold whole.

A model is refused, not sliced for hours, when it has more detail than `bloodletter.WORK` allows:
about a minute and a half for each of cutting it, its layers and its advice. `prepare_within`,
`Memo.within` and `Job.advice_within` take a `flat.Work` of your own.

### Plates

A model needn't know the printer. When it's larger than the bed, `bloodletter.plates` lays its loose
parts out anew on as few plates as hold them, each part as it stands, turned only about z, and you
slice each plate on its own:

```blood
/// The G-code of each plate that an STL file needs.
pub fn readme.plates(file: [u8], settings: bloodletter.Settings) -> Vec<str> fails { stl.Error, bloodletter.Error } {
    [bloodletter.plan(p, settings)?.print().gcode.clone() for p in bloodletter.plates(stl.decode(file)?, settings)?]
}
```

A model that fits is one plate, as it is. Parts that come within 2 mm of each other seen from
above stay together where they are: those printed in place to move, and whatever stands in another.
A part larger than the bed whichever way it's turned is refused.

## Use it in a web page

```bash
blood build webslicer --target wasm32-unknown-unknown --emit cdylib --release -o slicer.wasm
```

The module imports nothing. `webslicer/slicer.js` is a worker that loads it from `/slicer.wasm`, compiles it once, and
shares it and the layers among several workers. Its first lines say what to send it and what it answers.

## What's here

| Folder | |
| --- | --- |
| `bloodletter/` | The slicer |
| `webslicer/` | The WebAssembly module and its worker |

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
