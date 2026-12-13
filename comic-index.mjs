import { unzipSync } from "fflate";
import { isbn } from "./isbn.mjs";
import fs from "node:fs";
const cache = "cm101.tmp";
if (!fs.existsSync(cache)) {
  const r = await fetch(
    "https://github.com/mediaarts-db/dataset/releases/download/1.2.22/metadata101_ttl.zip",
  );
  if (!r.ok) throw Error("MADB " + r.status);
  fs.writeFileSync(cache, new Uint8Array(await r.arrayBuffer()));
}
const zip = fs.readFileSync(cache),
  names = [],
  ids = new Set();
unzipSync(zip, {
  filter: (f) => {
    if (f.name.endsWith(".ttl")) names.push(f.name);
    return false;
  },
});
for (const name of names) {
  const bytes = unzipSync(zip, { filter: (f) => f.name === name })[name];
  const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length);
  let pos = 0;
  while ((pos = buf.indexOf("schema:isbn", pos)) !== -1) {
    const end = buf.indexOf(10, pos);
    const line = buf.toString("utf8", pos, end < 0 ? buf.length : end);
    for (const [, s] of line.matchAll(/"([0-9Xx -]+)"/g)) {
      const id = isbn(s)?.isbn13;
      if (id?.startsWith("9784")) ids.add(Number(id.slice(4)));
    }
    pos += 11;
  }
  console.log(name, ids.size);
}
if (ids.size < 100000) throw Error("Insufficient manga ISBNs");
const out = Buffer.alloc(ids.size * 4);
[...ids].sort((a, b) => a - b).forEach((id, i) => out.writeUInt32LE(id, i * 4));
fs.writeFileSync("index/comics.bin", out);
