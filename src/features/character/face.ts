import { CELL_H, CELL_W } from "./spritePack";

/** Twice the size it is shown at, for sharp edges on a high-resolution screen. */
const FACE_H = 128;

let last: Promise<unknown> = Promise.resolve();

/** The picture's bytes. A `data:image/webp;base64,…` address isn't fetched: Pluto's own rules refuse that. */
async function bytesOf(sheet: string): Promise<Blob> {
  if (!sheet.startsWith("data:")) return (await fetch(sheet)).blob();
  const [head = "", body = ""] = sheet.split(",", 2);
  const raw = atob(body);
  return new Blob([Uint8Array.from(raw, (c) => c.charCodeAt(0))], { type: head.slice(5).split(";")[0] ?? "" });
}

async function draw(sheet: string): Promise<string> {
  // A bitmap, not an <img>: the browser keeps an <img>'s unpacked picture after it is gone
  // (measured: 25 sheets still held 300 MB). A closed bitmap is let go at once.
  const bitmap = await createImageBitmap(await bytesOf(sheet));
  try {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round((CELL_W * FACE_H) / CELL_H);
    canvas.height = FACE_H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No drawing surface.");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, CELL_W, CELL_H, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/webp", 0.9);
  } finally {
    bitmap.close();
  }
}

/**
 * The first idle frame of a character as a small still. A whole sheet takes 11.5 MB unpacked, a
 * still about 60 KB. One at a time: unpacking every sheet at once is the cost this avoids.
 */
export function faceOf(load: () => Promise<string>): Promise<string> {
  const mine = last.then(load).then(draw);
  last = mine.catch(() => undefined);
  return mine;
}
