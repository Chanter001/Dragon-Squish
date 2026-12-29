// Convert shipped .png.b64 layers to real .png files (for a future binary push).
import { readdir, readFile, writeFile } from "node:fs/promises";
const dir = new URL("../assets/portrait-layers/", import.meta.url);
for (const name of await readdir(dir)) {
  if (!name.endsWith(".png.b64")) continue;
  const text = await readFile(new URL(name, dir), "utf8");
  await writeFile(new URL(name.slice(0, -4), dir), Buffer.from(text.trim(), "base64"));
  console.log("wrote", name.slice(0, -4));
}
