#!/usr/bin/env node
// Lanternwalk's object sounds and realm beds, generated with ElevenLabs Sound
// Effects, then cut, levelled and encoded for the game.
//
//   ELEVENLABS_API_KEY=… node scripts/render-sounds.mjs             generate what is missing, build everything
//   node scripts/render-sounds.mjs --build                          build from the takes already on disk (no key)
//   … node scripts/render-sounds.mjs match owl --again              new takes for some sounds
//
// The key needs the "Sound Effects" permission. It is read from the
// environment only: never write it here. Raw takes are kept in SOUND_RAW
// (default .sound-raw/, git-ignored) so a rebuild costs nothing; a generation
// costs about 10 credits per second.
//
// Kinds:
//   shots — several separate hits in one generation (cheap), split on silence
//           into equal slots, peak 0.72 each: assets/audio/foley/<name>.m4a.
//           `patter` re-lays the hits as one fast run instead.
//           `n` takes of `slot` seconds; they must match FOLEY in audio.js.
//           `at` names the takes by hand (seconds) where silence can't.
//   loop  — one seamless texture, −20 dBFS RMS: assets/audio/field/<name>.m4a.

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RAW = process.env.SOUND_RAW || path.join(ROOT, ".sound-raw");
const SR = 44100;
const CLEAN = "clean isolated recording, no music, no voices";

// [kind, seconds to generate, prompt, build options]
export const SOUNDS = {
  // ---- realm beds ----
  yard_gold:    ["loop", 20, "Quiet mountain meadow at golden hour, soft breeze moving through long grass and a few pine trees, small songbirds far away, natural field recording, no music, no voices, no traffic"],
  cellar_stone: ["loop", 20, "Room tone inside an old empty stone cellar, still damp air, very faint draught from a small window well, quiet and natural, no machinery, no music, no voices, no dripping"],
  clearing_noon:["loop", 20, "Warm sunny woodland clearing at noon, grasshoppers and cicadas chirring softly in dry grass, light breeze, a few distant birds, natural field recording, no music, no voices"],
  square_near:  ["loop", 20, "Cafe terrace on a pedestrian city square in the morning, soft unintelligible murmur, a few cups, footsteps on stone, a fountain across the square, light traffic beyond, no music"],
  city_below:   ["loop", 20, "A big city heard from a high rooftop, soft distant wash of traffic far below, open air, calm and wide, no music, no voices, no sirens"],
  wind_tower:   ["loop", 20, "Steady strong wind at the top of a skyscraper, open air rushing past steel railings, low buffeting with an airy whistle, no leaves, no birds, no music, no voices"],
  office_open:  ["loop", 20, "Busy open-plan office, several people typing on keyboards, soft murmur of colleagues talking in the background, chairs and paper, steady ambience, no music"],
  lift_idle:    ["loop", 15, "Inside a small modern elevator cabin standing still, soft ventilation fan and faint electrical hum, close and quiet, no music, no voices"],
  mri_idle:     ["loop", 20, "MRI machine idle in a hospital room, rhythmic pumping chirp chirp chirp of the cryogenic cooler about once per second, constant, over a quiet fan, no voices, no music"],
  // ---- machines that run for as long as the scene says ----
  lift_ride:    ["loop", 7, "Constant steady hum of an elevator motor while the cabin travels, continuous low mechanical drone with a faint rolling rumble, nothing else happens, no clicks, no bell, no voices, no music"],
  mri_knock:    ["loop", 8, "MRI scanner scanning, heard from inside the bore, loud fast rhythmic knocking and hammering, steady tempo, mechanical, no voices, no music"],
  mri_buzz:     ["loop", 8, "MRI scanner echo planar sequence, heard from inside the bore, loud pulsing electronic buzzing tone, steady rhythm, no voices, no music"],
  mri_table:    ["loop", 4, "Motorised hospital scanner bed sliding slowly on rails, smooth quiet electric motor whirr, steady, no voices, no music"],
  light_hum:    ["loop", 4, "Electrical transformer hum, constant 100 hertz mains buzz of an old fluorescent tube, close, steady drone, no music, no voices"],
  slither:      ["loop", 6, "A large snake sliding slowly and continuously through dry grass and leaves, close-up, soft scaly rustle, no hiss, no music, no voices"],
  // ---- the dog ----
  dog_whine:    ["shots", 5, "Sad puppy dog whimper, three soft whimpers, real recording, no music", { n: 3, slot: 0.55, at: [1.54, 2.1, 2.76] }],
  dog_sniff:    ["shots", 5, `A dog sniffing the ground, quick little nose sniffs in three separate bursts with silence between them, close-up, ${CLEAN}`, { n: 2, slot: 0.8 }],
  dog_lap:      ["shots", 4, `A dog drinking water from a metal bowl, steady wet lapping of the tongue, close-up, ${CLEAN}`, { n: 1, slot: 3.0, steady: true }],
  dog_chomp:    ["shots", 3, `A dog's jaws closing on a rubber ball, soft wet mouth chomp, three separate times with silence between, close-up, ${CLEAN}`, { n: 3, slot: 0.35 }],
  dog_collar:   ["shots", 5, `Small metal dog tags jingling lightly on a collar, four separate short jingles with silence between them, close-up, ${CLEAN}`, { n: 4, slot: 0.5 }],
  dog_shake:    ["shots", 3, `A big dog shaking its whole body dry, ears flapping and collar tags rattling, one shake, ${CLEAN}`, { n: 1, slot: 1.3 }],
  paw_grass:    ["shots", 5, `Single soft paw steps of a dog on short grass, eight separate quiet thuds with silence between them, close-up foley, ${CLEAN}`, { n: 4, slot: 0.26 }],
  ball_grass:   ["shots", 4, `A rubber ball landing on a grass lawn, soft dull bounce, four separate single bounces with silence between, close-up foley, ${CLEAN}`, { n: 2, slot: 0.32 }],
  // ---- outdoors ----
  songbird:     ["shots", 10, "A small European songbird singing short clear whistled phrases, five separate phrases with silence between them, close, quiet forest edge, no music, no other birds", { n: 4, slot: 1.6 }],
  owl:          ["shots", 6, `A tawny owl hooting once in the distance at night, then a pause, then hooting again, ${CLEAN}`, { n: 1, slot: 2.0 }],
  crow:         ["shots", 5, `A crow cawing across a field, two separate groups of caws with silence between them, distant, ${CLEAN}`, { n: 1, slot: 2.6 }],
  bee:          ["shots", 4, `One bumblebee buzzing slowly past in the open air, close, ${CLEAN}`, { n: 1, slot: 3.2, steady: true }],
  gust_grass:   ["shots", 5, `A gust of wind sweeping through long dry grass, rising and falling once, ${CLEAN}`, { n: 1, slot: 3.6, steady: true }],
  // ---- the cellar ----
  joist:        ["shots", 6, `Old wooden ceiling beams creaking quietly in an old house, four separate slow creaks with silence between them, ${CLEAN}`, { n: 2, slot: 1.2 }],
  steps_above:  ["shots", 5, `Muffled footsteps of someone walking slowly across a wooden floor upstairs, heard from the room below, ${CLEAN}`, { n: 1, slot: 3.4, steady: true }],
  fly:          ["shots", 4, `One housefly buzzing around a small room, passing close, ${CLEAN}`, { n: 1, slot: 3.0, steady: true }],
  spider_legs:  ["shots", 4, `Many tiny light dry taps on a stone slab in fast irregular succession, like fingernails drumming very softly, close-up foley, ${CLEAN}`, { n: 1, slot: 3.0, patter: 36 }],
  bristle:      ["shots", 3, `A few dry straw bristles brushed quickly over stone, five separate very short scratchy flicks with silence between, close-up foley, ${CLEAN}`, { n: 3, slot: 0.3, at: [1.16, 1.56, 2.12] }],
  // ---- the snake ----
  snake_strike: ["shots", 3, `A snake striking, one fast short whip of air and a soft heavy body thump on dry ground, two separate times with silence between, ${CLEAN}`, { n: 1, slot: 0.6 }],
  // ---- heights ----
  rail_shake:   ["shots", 4, "Metal handrail shaken quickly, several short rattling clanks of steel, close-up foley, no music", { n: 1, slot: 1.6, at: [0.9] }],
  coin_stone:   ["shots", 5, `A single coin dropped on stone pavement, it rings, bounces and settles, two separate times with silence between, ${CLEAN}`, { n: 1, slot: 1.5 }],
  coin_water:   ["shots", 3, `A small coin plopping into a fountain basin, one tiny clean water plop, two separate times with silence between, ${CLEAN}`, { n: 2, slot: 0.7 }],
  glass_floor:  ["shots", 4, `A thick glass floor panel taking weight, short dull glass knock and faint creak, three separate times with silence between, close, ${CLEAN}`, { n: 1, slot: 0.5 }],
  gust_tower:   ["shots", 6, `One strong gust of wind rushing past the edge of a skyscraper roof, rising and falling, low howl, no leaves, ${CLEAN}`, { n: 1, slot: 3.6, steady: true }],
  pigeon:       ["shots", 5, `A city pigeon cooing, two separate soft coos with silence between them, close, ${CLEAN}`, { n: 2, slot: 1.5, at: [0.55, 2.7] }],
  wings:        ["shots", 3, `One pigeon taking off, quick flapping wings flying away, ${CLEAN}`, { n: 1, slot: 1.5 }],
  gull:         ["shots", 5, "Herring gull calling, loud clear mew calls at the harbour, real recording, no music", { n: 3, slot: 0.75 }],
  car_horn:     ["shots", 4, `A car horn far away down a city street, two separate short honks with silence between them, echoing between buildings, ${CLEAN}`, { n: 1, slot: 1.2 }],
  siren:        ["shots", 8, `A European ambulance siren passing far away through a city, distant and soft, ${CLEAN}`, { n: 1, slot: 7.0, steady: true }],
  // ---- the dark house ----
  match:        ["shots", 3, `Striking one wooden match on a matchbox, it catches and flares, then burns softly, close-up foley, ${CLEAN}`, { n: 1, slot: 1.8 }],
  twig_glass:   ["shots", 5, `Fingernail tapping on a window pane, single light clicks on glass, one tap every second, close, dry quiet room, ${CLEAN}`, { n: 5, slot: 0.3 }],
  curtain:      ["shots", 4, `A heavy fabric curtain swaying in a draught, two separate soft cloth rustles with silence between them, close-up foley, ${CLEAN}`, { n: 2, slot: 1.2 }],
  coat:         ["shots", 3, `A hand brushing over a thick wool coat hanging on a hook, soft cloth, two separate times with silence between, close-up foley, ${CLEAN}`, { n: 2, slot: 0.6, at: [0.86, 2.08] }],
  eaves:        ["shots", 6, `Night wind blowing past a house, breathy airy whoosh through a small gap at a window frame, rising and falling once, no howling animal, ${CLEAN}`, { n: 1, slot: 4.2, steady: true }],
  wall_clock:   ["shots", 5, `A small wall clock ticking slowly in a quiet room, single clear soft ticks, one per second, close, ${CLEAN}`, { n: 4, slot: 0.2 }],
  step_soft:    ["shots", 6, `Single slow footsteps in socks on thick carpet, eight separate soft muffled steps with silence between them, close-up foley, ${CLEAN}`, { n: 6, slot: 0.5 }],
  // ---- small spaces ----
  door_open:    ["shots", 3, `Interior wooden door, the handle turns and it swings open, one time, close, small room, ${CLEAN}`, { n: 1, slot: 1.5 }],
  door_close:   ["shots", 3, `Interior wooden door swinging shut gently and the latch clicking home, one time, close, small room, ${CLEAN}`, { n: 1, slot: 1.3, tail: true }],
  booth_open:   ["shots", 3, `Glass door of a modern office phone booth opening, soft rubber seal letting go, magnetic catch, one time, close, ${CLEAN}`, { n: 1, slot: 1.0 }],
  booth_close:  ["shots", 3, `Glass door of a modern office phone booth closing with a soft airtight rubber thud, one time, close, ${CLEAN}`, { n: 1, slot: 1.2, tail: true }],
  lift_open:    ["shots", 4, `Elevator doors sliding open smoothly, small motor and rollers, one time, heard from inside the cabin, ${CLEAN}`, { n: 1, slot: 2.0 }],
  lift_close:   ["shots", 4, `Elevator doors sliding closed smoothly and meeting with a soft thud, one time, heard from inside the cabin, ${CLEAN}`, { n: 1, slot: 2.0, tail: true }],
  lift_ding:    ["shots", 2, `Elevator arrival bell, one soft clear ding, ${CLEAN}`, { n: 1, slot: 1.6 }],
  lift_button:  ["shots", 3, `Pressing an elevator floor button, one small soft plastic click, one time, close-up, ${CLEAN}`, { n: 1, slot: 0.45 }],
  cord_switch:  ["shots", 3, `Pull-cord light switch, one crisp click-clack, three separate times with silence between, close-up, ${CLEAN}`, { n: 2, slot: 0.35 }],
  vent_swell:   ["shots", 6, `Air conditioning vent in a small room starting up, soft air flow rising and then fading away, ${CLEAN}`, { n: 1, slot: 4.0, steady: true }],
  pipes:        ["shots", 6, `Metal radiator pipe ticking as it cools, sharp small metallic ticks, one every second, close, very quiet room, ${CLEAN}`, { n: 4, slot: 0.35 }],
  cabin_creak:  ["shots", 4, `A metal elevator cabin creaking faintly, three separate small creaks with silence between them, close, ${CLEAN}`, { n: 1, slot: 1.3, at: [1.45] }],
  far_door:     ["shots", 4, `A door closing far down a corridor, muffled, two separate times with silence between, ${CLEAN}`, { n: 1, slot: 0.9 }],
  // ---- hands, breath, lantern ----
  block_wood:   ["shots", 4, `A small wooden toy block dropped on a wooden table, four separate single knocks with silence between them, close-up foley, ${CLEAN}`, { n: 2, slot: 0.7 }],
  gasp:         ["shots", 4, "A quick quiet startled breath in through the mouth, breathy, no voice, three separate gasps with silence between them, close, no music", { n: 1, slot: 0.6 }],
  lantern_lit:  ["shots", 3, `Gas burner igniting with a soft whoomp, then a small steady flame, one time, close, gentle, ${CLEAN}`, { n: 1, slot: 1.6 }],
};

// The takes and slots here must be the ones the game reads.
const game = readFileSync(path.join(ROOT, "src/app/audio.js"), "utf8");
for (const [name, [kind, , , o]] of Object.entries(SOUNDS)) {
  const row = game.match(new RegExp(`\\b${name}: \\[(\\d+), ([\\d.]+)\\]`));
  if (kind === "loop" ? game.includes(`"${name}"`) : row && +row[1] === o.n && +row[2] === o.slot) continue;
  console.error(`${name}: src/app/audio.js doesn't list it with the same takes and slot`); process.exitCode = 1;
}

const args = process.argv.slice(2), flags = new Set(args.filter((a) => a.startsWith("--")));
const names = args.filter((a) => !a.startsWith("--"));
const unknown = names.filter((n) => !SOUNDS[n]);
if (unknown.length) { console.error("unknown sound: " + unknown.join(", ")); process.exit(1); }
const todo = names.length ? names : Object.keys(SOUNDS);
const raw = (name) => path.join(RAW, name + ".audio");
mkdirSync(RAW, { recursive: true });

// ---------- generate ----------
async function generate(name) {
  const [kind, seconds, text] = SOUNDS[name];
  const body = { text, duration_seconds: seconds, prompt_influence: kind === "loop" ? 0.45 : 0.6, loop: kind === "loop", model_id: "eleven_text_to_sound_v3" };
  for (let attempt = 1; ; attempt++) {
    const r = await fetch("https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128", {
      method: "POST", signal: AbortSignal.timeout(90000),
      headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (r.ok) {
      writeFileSync(raw(name), Buffer.from(await r.arrayBuffer()));
      return Number(r.headers.get("character-cost")) || seconds * 40;
    }
    const msg = (await r.text()).slice(0, 300);
    if ((r.status === 429 || r.status >= 500) && attempt < 4) { await new Promise((ok) => setTimeout(ok, 2500 * attempt)); continue; }
    throw new Error(`${name}: ${r.status} ${msg}`);
  }
}

// ---------- cut and level ----------
const ff = (a, input) => new Promise((ok, no) => {
  const p = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", ...a]), out = [], err = [];
  p.stdout.on("data", (d) => out.push(d)); p.stderr.on("data", (d) => err.push(d));
  p.on("close", (code) => (code ? no(new Error(String(Buffer.concat(err)))) : ok(Buffer.concat(out))));
  p.stdin.on("error", () => {}); p.stdin.end(input);
});
const load = async (file) => { const b = await ff(["-i", file, "-af", "highpass=f=60,highpass=f=60", "-ac", "1", "-ar", String(SR), "-f", "f32le", "-"]); return new Float32Array(new Uint8Array(b).buffer); };
const peakOf = (x) => { let p = 0; for (const v of x) p = Math.max(p, Math.abs(v)); return p; };
function envelope(x, ms = 5) {
  const w = Math.round(SR * ms / 1000), out = new Float32Array(Math.ceil(x.length / w));
  for (let i = 0; i < out.length; i++) { let p = 0; for (let j = i * w; j < Math.min(x.length, (i + 1) * w); j++) p = Math.max(p, Math.abs(x[j])); out[i] = p; }
  return { env: out, w };
}
// Separate hits: rises over a floor tied to the loudest one, at least `gap` apart.
// Heard through a high-pass, so a rumble under the takes can't hide the pauses.
function onsets(input, gap) {
  const x = new Float32Array(input.length); let low = 0; const a = 1 - Math.exp(-2 * Math.PI * 250 / SR);
  for (let i = 0; i < x.length; i++) { low += a * (input[i] - low); x[i] = input[i] - low; }
  const { env, w } = envelope(x), top = peakOf(env), sorted = Float32Array.from(env).sort();
  const floor = Math.max(top * 0.06, sorted[Math.floor(sorted.length * 0.35)] * 2.5), hits = [];
  for (let i = 0, quiet = 1e9; i < env.length; i++) {
    if (env[i] > floor) { if (quiet * w / SR > gap) { let p = 0; for (let j = i; j < Math.min(env.length, i + Math.round(0.4 * SR / w)); j++) p = Math.max(p, env[j]); hits.push({ at: i * w, p }); } quiet = 0; } else quiet++;
  }
  return hits.filter((h) => h.p > top * 0.18);
}
function cut(x, at, len, fadeOut) {
  const out = new Float32Array(len), from = Math.max(0, at - Math.round(0.006 * SR));
  out.set(x.subarray(from, Math.min(x.length, from + len)));
  const a = Math.round(0.003 * SR), z = Math.min(len >> 1, Math.round(fadeOut * SR));
  for (let i = 0; i < a; i++) out[i] *= i / a;
  for (let i = 0; i < z; i++) out[len - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / z);
  const p = peakOf(out); if (p > 0) for (let i = 0; i < len; i++) out[i] *= 0.72 / p;
  return out;
}
async function encode(x, file, kbps, filter = "anull") {
  mkdirSync(path.dirname(file), { recursive: true });
  await ff(["-y", "-f", "f32le", "-ar", String(SR), "-ac", "1", "-i", "-", "-af", filter, "-ar", "32000", "-c:a", "aac", "-b:a", kbps + "k", "-movflags", "+faststart", file], Buffer.from(x.buffer, x.byteOffset, x.byteLength));
}
async function build(name) {
  const [kind, , , o = {}] = SOUNDS[name], x = await load(raw(name));
  if (kind === "loop") {
    let sum = 0; for (const v of x) sum += v * v;
    const rms = Math.sqrt(sum / x.length), k = 0.1 / rms, out = x.map((v) => v * k);
    await encode(out, path.join(ROOT, "assets/audio/field", name + ".m4a"), 48, "alimiter=limit=0.7:attack=4:release=80:level=false");
    return `loop ${(x.length / SR).toFixed(1)} s, gain ${(20 * Math.log10(k)).toFixed(1)} dB, limited by ${Math.max(0, 20 * Math.log10(peakOf(out) / 0.7)).toFixed(1)} dB`;
  }
  const len = Math.round(o.slot * SR), hits = onsets(x, Math.min(0.22, o.slot * 0.6));
  if (!hits.length) throw new Error(name + ": silent take");
  if (o.patter) { // single ticks laid down at a walking spider's pace: eight feet, no two alike
    const out = new Float32Array(len), tick = Math.round(0.03 * SR); let seed = 7;
    for (const h of hits) h.p = peakOf(x.subarray(Math.max(0, h.at - 80), h.at - 80 + tick));   // each tick levelled on its own
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let t = 0; t < len - tick; t += Math.round(SR / o.patter * (0.45 + 1.1 * rnd()))) {
      const h = hits[Math.floor(rnd() * hits.length)], k = (0.35 + 0.65 * rnd()) / h.p;
      for (let i = 0; i < tick; i++) out[t + i] += (x[h.at - 80 + i] || 0) * k * Math.min(1, i / 40) * (1 - i / tick);
    }
    const p = peakOf(out); await encode(out.map((v) => v * 0.72 / p), path.join(ROOT, "assets/audio/foley", name + ".m4a"), 56);
    return `patter from ${hits.length} ticks`;
  }
  let picks;
  if (o.at) picks = o.at.map((sec) => Math.round(sec * SR));
  else if (o.steady) picks = [Math.min(hits[0].at, Math.max(0, x.length - len))];
  else if (o.tail) { // ends on its last hit (a latch, doors meeting): keep the end of the event
    const { env, w } = envelope(x), top = peakOf(env); let end = env.length - 1; while (end > 0 && env[end] < top * 0.05) end--;
    picks = [Math.max(0, Math.min(end * w + Math.round(0.12 * SR) - len, x.length - len))];
  } else picks = hits.filter((h, i) => i === 0 || h.at - hits[i - 1].at > len * 0.5).sort((a, b) => b.p - a.p).slice(0, o.n).sort((a, b) => a.at - b.at).map((h) => h.at);
  const found = picks.length, out = new Float32Array(len * o.n);
  for (let i = 0; i < o.n; i++) out.set(cut(x, picks[i % found], len, o.steady ? Math.min(0.5, o.slot * 0.2) : Math.min(0.12, o.slot * 0.3)), i * len);
  await encode(out, path.join(ROOT, "assets/audio/foley", name + ".m4a"), 56);
  return `${found}/${o.n} takes of ${o.slot} s` + (found < o.n ? "   <-- repeats a take" : "");
}

// Four at a time: enough to be quick, not enough to swamp the API or the machine.
async function each(list, fn) {
  const queue = list.slice();
  await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await fn(queue.shift(), queue); }));
}
const need = flags.has("--build") ? [] : todo.filter((n) => flags.has("--again") || !existsSync(raw(n)));
if (need.length) {
  if (!process.env.ELEVENLABS_API_KEY) { console.error("ELEVENLABS_API_KEY is not set (or use --build)"); process.exit(1); }
  let spent = 0, failed = 0;
  await each(need, async (n, queue) => {
    try { const c = await generate(n); spent += c; console.log(`made ${n} (${c} credits)`); }
    catch (e) { failed++; console.error(e.message); if (/missing_permissions|quota/.test(e.message)) queue.length = 0; }
  });
  console.log(`credits this run: ${spent}` + (failed ? `, ${failed} failed` : ""));
}
await each(todo.filter((n) => existsSync(raw(n))), async (n) => {
  try { console.log(n.padEnd(14), await build(n)); } catch (e) { process.exitCode = 1; console.error(`!! ${n}: ${e.message}`); }
});
