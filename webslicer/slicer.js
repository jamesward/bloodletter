// A worker that slices: slicer.wasm (from webslicer/, in Blood) does it, layer by layer, so
// that the page stays quick and hears how far it is. It takes one {file, settings, plate} and answers
// with {done, of} for each step, and at the end {segments, ends, summary, gcode, plates} or {error}.
// `plate` is from 0, and `plates` is how many the model is for this printer. `gcode` is a Blob,
// made of pieces, as the G-code of a large print is more than one buffer should hold.
// It starts more workers like itself, which get a `share` and the compiled `module` too: of every
// `of` blocks of layers they plan the one with number `mine`, and send each layer back.
let x

// Freed only when `use` returns: after a trap the module refuses every call, `blood_free` too, and
// freeing in a `finally` would trap again and hide the first error. The worker then starts a new module.
function lent(bytes, use) {
  const size = Math.max(bytes, 1), at = x.blood_alloc(size, 8)
  if (!at) throw new Error('out of memory')
  const r = use(at)
  x.blood_free(at, size, 8)
  return r
}
const copyIn = list => {
  const at = x.blood_alloc(Math.max(list.byteLength, 1), 8)
  if (!at) throw new Error('out of memory')
  new list.constructor(x.memory.buffer, at, list.length).set(list)
  return at
}
/** What `fill` writes to `count` items of memory. A call may move the memory, so it's looked up after. */
const taken = (Kind, count, fill) => lent(count * Kind.BYTES_PER_ELEMENT, at => {
  const n = fill(at, count)
  return new Kind(x.memory.buffer, at, n).slice()
})
const text = work => taken(Uint8Array, x.slice_text_len(work), (at, n) => x.slice_text(work, at, n))

/** Starts the module, compiled once by the first worker, and cuts the model. */
async function begin({ file, settings, plate = 0 }, module) {
  x = (await WebAssembly.instantiate(await module, {})).exports
  x.__wasm_call_ctors()
  const stl = new Uint8Array(file), wanted = new TextEncoder().encode(JSON.stringify(settings))
  const work = x.slice_start(copyIn(stl), stl.length, copyIn(wanted), wanted.length, plate)
  return { work, count: x.slice_count(work), plates: x.slice_plates(work) }
}

/** Layers in a block. A layer is quicker to plan right after the one below it. */
const BLOCK = 12
function* own(mine, of, count) {
  for (let from = mine * BLOCK; from < count; from += of * BLOCK) for (let i = from; i < Math.min(from + BLOCK, count); i++) yield i
}

/** What `slice_layer` answers for a layer with more detail than the module may work on. */
const REFUSED = 0xffffffff
/** A layer the module refused, with its reason. */
class Refused extends Error {}

/** Plans a layer. The answer is what to draw of it. */
function plan(work, i) {
  // A u32 comes back as a signed number.
  const n = x.slice_layer(work, i) >>> 0
  if (n === REFUSED) throw new Refused(new TextDecoder().decode(text(work)))
  return taken(Float32Array, n, (at, n) => x.slice_numbers(work, at, n))
}

async function help(data) {
  const { work, count } = await begin(data, data.module)
  try {
    for (const i of own(data.share.mine, data.share.of, count)) {
      const numbers = plan(work, i), packed = taken(Float64Array, x.slice_pack(work, i), (at, n) => x.slice_packed(work, at, n))
      postMessage({ i, numbers, packed }, [numbers.buffer, packed.buffer])
    }
  } catch (e) {
    if (!(e instanceof Refused)) throw e
    postMessage({ refused: e.message })
  }
  postMessage({ over: true })
}

/** Helpers for the layers that aren't this worker's own. What they send goes to `got`.
 * They start at once, and get the module when it's compiled, so that it's fetched only once. */
function helpers(data, module, of, got) {
  return Array.from({ length: of - 1 }, (_, k) => new Promise(over => {
    let worker
    // One that fails, for want of memory perhaps, leaves its layers to this worker.
    const end = () => { worker?.terminate(); over() }
    try {
      worker = new Worker('/slicer.js')
      worker.onmessage = e => e.data.i === undefined && !e.data.refused ? end() : got(e.data)
      worker.onerror = end
      module.then(m => worker.postMessage({ ...data, module: m, share: { mine: k + 1, of } }), end)
    } catch { end() }
  }))
}

async function slice(data) {
  // A small model is done before a helper has started.
  const of = data.alone ? 1 : data.file.byteLength < 100_000 ? 1 : Math.max(1, Math.min(6, navigator.hardwareConcurrency || 1))
  const early = [], parts = []
  // Why a helper couldn't plan a layer: then the model can't be sliced.
  let take = m => early.push(m), done = 0, told = 0, refused
  const module = WebAssembly.compileStreaming(fetch('/slicer.wasm'))
  const helping = helpers(data, module, of, m => take(m))
  const { work, count, plates } = await begin(data, module)
  if (!count) return { error: new TextDecoder().decode(text(work)) || 'out of memory' }
  const add = (i, numbers) => {
    parts[i] = numbers
    done++
    if (performance.now() - told > 60) { postMessage({ done, of: count }); told = performance.now() }
  }
  take = ({ i, numbers, packed, refused: why }) => {
    if (why) { refused ??= why; return }
    const put = lent(packed.byteLength, at => {
      new Float64Array(x.memory.buffer, at, packed.length).set(packed)
      return x.slice_put(work, i, at, packed.length)
    })
    if (put) add(i, numbers)
  }
  early.forEach(take)
  try {
    for (const i of own(0, of, count)) {
      if (refused) return { error: refused }
      add(i, plan(work, i))
      // Lets in what the helpers sent.
      if (of > 1) await new Promise(next => setTimeout(next))
    }
    await Promise.all(helping)
    if (refused) return { error: refused }
    for (let i = 0; i < count; i++) if (!parts[i]) add(i, plan(work, i))
  } catch (e) {
    // The helpers stop with this worker.
    if (e instanceof Refused) return { error: e.message }
    throw e
  }

  const good = x.slice_finish(work), out = text(work)
  if (!good) return { error: new TextDecoder().decode(out) }
  // The G-code comes a piece at a time, so that the module never holds it whole.
  const pieces = []
  while (x.slice_gcode(work)) pieces.push(text(work))
  const ends = new Uint32Array(count), segments = new Float32Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  parts.forEach((p, i) => { segments.set(p, at); at += p.length; ends[i] = at / 6 })
  return { segments, ends, summary: JSON.parse(new TextDecoder().decode(out)), gcode: new Blob(pieces, { type: 'text/x.gcode' }), plates }
}

onmessage = async e => {
  try {
    if (e.data.share) return await help(e.data)
    const r = await slice(e.data)
    postMessage(r, r.error ? [] : [r.segments.buffer, r.ends.buffer])
  } catch (error) {
    // A trap in the module, most likely for want of memory.
    postMessage({ error: `This model is too much for the slicer here (${error.message}). Try thicker layers.` })
  }
}
