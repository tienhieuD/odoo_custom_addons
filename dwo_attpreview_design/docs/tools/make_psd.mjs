// Writes voyage.psd (layers, groups, one hidden layer, the flat picture) from the PNGs of make_samples.py.
// Needs: npm install ag-psd pngjs.  Run: node make_psd.mjs OUTDIR
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { writePsd, initializeCanvas } = require("ag-psd");
const { PNG } = require("pngjs");
const out = process.argv[2];
const load = (p) => { const png = PNG.sync.read(fs.readFileSync(p)); return { width: png.width, height: png.height, data: new Uint8ClampedArray(png.data) }; };
const L = (name, key, extra = {}) => ({ name, left: 0, top: 0, imageData: load(`${out}/layers/${key}.png`), ...extra });
const flat = load(`${out}/poster.png`);
const psd = {
    width: flat.width, height: flat.height, imageData: flat,
    children: [
        L("Nebula photo", "nebula_photo"), L("Shade", "shade", { opacity: 0.9 }), L("Earth", "earth"),
        { name: "Typography", opened: true, children: [L("Title", "title"), L("Call to action", "call_to_action")] },
        L("Credits", "credits"), L("Guides (hidden)", "guides", { hidden: true }),
    ],
};
fs.writeFileSync(`${out}/voyage.psd`, Buffer.from(writePsd(psd, { generateThumbnail: false })));
console.log("voyage.psd written");
