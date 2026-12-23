// The feedback box's address (src/app/handlers.js, openFeedback).
//
//   GET  → { on: true|false }   is there somewhere to keep a note?
//   POST { rating, text, context, ref, lang, diag }  → keeps it as one text file
//
// Notes go into a PRIVATE Vercel Blob store: Vercel dashboard → the project →
// Storage → Create → Blob → access "Private" → connect it to this project,
// then redeploy. Read them there, in the store's file browser, under
// feedback/<day>/. Until a store is connected GET answers "off" and the game
// offers email and copying instead.
//
// Nothing about the sender is kept: no address, no cookie, no identifier.
import { put } from "@vercel/blob";

const LIMIT = 12000;                       // bytes in one request
const store = () => !!(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const text = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max) : "");
const word = (v, max) => text(v, max).replace(/[^\w.-]/g, "");

// A brake on a flood, per running copy of this function.
let since = 0, count = 0;
function tooMany(now) {
  if (now - since > 60000) { since = now; count = 0; }
  return ++count > 40;
}

export function GET() { return json(200, { on: store() }); }

export async function POST(request) {
  if (!store()) return json(503, { ok: false, why: "off" });
  // Only the game's own pages.
  const origin = request.headers.get("origin"), host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  try { if (origin && host && new URL(origin).host !== host) return json(403, { ok: false }); } catch { return json(403, { ok: false }); }
  const now = Date.now();
  if (tooMany(now)) return json(429, { ok: false });
  let body;
  try {
    const raw = await request.text();
    if (raw.length > LIMIT) return json(413, { ok: false });
    body = JSON.parse(raw);
  } catch { return json(400, { ok: false }); }
  if (!body || typeof body !== "object" || body.website) return json(400, { ok: false });   // (a field people never see)
  const rating = Number.isInteger(body.rating) && body.rating >= 1 && body.rating <= 5 ? body.rating : null;
  const note = text(body.text, 4000);
  if (!rating && !note) return json(400, { ok: false });
  const at = new Date(now).toISOString(), ref = word(body.ref, 32), lang = word(body.lang, 5), context = text(body.context, 120);
  const head = [rating ? rating + " of 5" : "no rating", "when: " + at, context && "where: " + context, ref && "came from: " + ref, lang && "language: " + lang].filter(Boolean);
  const diag = text(body.diag, 4000);
  const file = head.join("\n") + "\n\n" + (note || "(no words)") + "\n" + (diag ? "\n---\n" + diag + "\n" : "");
  // The name says enough to skim the list: time, rating, language, source.
  const name = [at.slice(11, 19).replace(/:/g, "-"), rating ? rating + "of5" : "note", lang, ref].filter(Boolean).join("_");
  try {
    await put(`feedback/${at.slice(0, 10)}/${name}.txt`, file, { access: "private", contentType: "text/plain; charset=utf-8", addRandomSuffix: true });
    return json(200, { ok: true });
  } catch (e) {
    console.error("feedback: could not be kept:", (e && e.message) || e);
    return json(502, { ok: false });
  }
}
