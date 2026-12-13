import fs from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
export async function get(url, image = false) {
  for (let n = 1; n <= 3; n++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(16000) });
      if (r.status === 404) return null;
      if (!r.ok) throw Error(String(r.status));
      if (image)
        return (
          r.headers.get("content-type")?.startsWith("image/") &&
          (await r.arrayBuffer()).byteLength > 1500
        );
      return await r.text();
    } catch (e) {
      fs.appendFileSync(
        "errors.log",
        new Date().toISOString() + " " + url + " " + e + "\n",
      );
      if (n === 3) throw e;
      await wait(n * 5000);
    }
  }
}
export const now = () => new Date().toISOString();
export function save(file, data) {
  fs.writeFileSync(file + ".tmp", JSON.stringify(data));
  fs.renameSync(file + ".tmp", file);
}
