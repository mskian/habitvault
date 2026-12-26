import { writeFile } from "node:fs/promises";

const res = await fetch("https://fonts.googleapis.com/css2?family=Google+Sans:wght@400..700&display=swap", {headers: {"User-Agent": "Mozilla/5.0 Chrome/134.0.0.0 Safari/537.36"}});
const block = (await res.text()).split("}").find(part => part.includes("U+0000-00FF") && part.includes("400 700"));
const url = block?.match(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.woff2)\)/)?.[1];
if (!url) throw new Error("Google Sans variable font is unavailable. Keeping the bundled copy.");
const font = await fetch(url);
const bytes = Buffer.from(await font.arrayBuffer());
if (!font.ok || bytes.toString("ascii",0,4) !== "wOF2") throw new Error("Invalid font download.");
await writeFile(new URL("../public/fonts/GoogleSans-Regular.woff2",import.meta.url),bytes);
