// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
// Sandboxed design-file viewer page: the parent sends the bytes of the file (postMessage), everything is decoded and
// drawn here in the browser. Photoshop (ag-psd), Illustrator (PDF by pdf.js), SVG (as a picture, so no script runs),
// and the preview pictures saved inside Sketch, Adobe XD, Figma, Krita, OpenRaster, Procreate, CorelDRAW, InDesign,
// Affinity and Clip Studio files. Nothing is fetched from anywhere but the libraries of this module.
import { unzipSync, gunzipSync, strFromU8 } from "/dwo_attpreview_design/asset/lib/ZmZsYXRl/fflate.browser.js";

const SOURCE = "dwo_attpreview_design";
const LIB = "/dwo_attpreview_design/asset/lib/";
const MAX_SIDE = 32767;
const MAX_PIXELS = 268000000;
const $ = (id) => document.getElementById(id);
const stage = $("stage"), sheet = $("sheet"), info = $("info"), layersEl = $("layers"), busy = $("busy");
const pagerEl = $("pager"), pageLabel = $("page-label");

let pages = [], index = 0, cur = null, dark = false;
let layerTree = null;
const view = { x: 0, y: 0, s: 1 };

// ---------------------------------------------------------------------------------------------------- bridge
const send = (data) => window.parent.postMessage(Object.assign({ source: SOURCE }, data), "*");
const fail = (err) => {
    const text = err && err.message ? err.message : String(err);
    console.warn("[" + SOURCE + "] cannot display the file:", text);
    send({ type: "error", message: text });
};
window.addEventListener("error", (e) => fail(e.error || e.message));
window.addEventListener("unhandledrejection", (e) => fail(e.reason));

// ---------------------------------------------------------------------------------------------------- pan and zoom
function applyView() {
    sheet.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.s})`;
}
function fit() {
    if (!cur) return;
    const W = stage.clientWidth, H = stage.clientHeight, margin = 16;
    let s = Math.min((W - 2 * margin) / cur.w, (H - 2 * margin) / cur.h);
    s = Math.min(s, cur.vector ? 16 : 1);
    if (!(s > 0)) s = 1;
    view.s = s;
    view.x = (W - cur.w * s) / 2;
    view.y = (H - cur.h * s) / 2;
    applyView();
}
function zoomAt(px, py, factor) {
    const next = Math.min(Math.max(view.s * factor, 0.02), 40);
    const k = next / view.s;
    view.x = px - (px - view.x) * k;
    view.y = py - (py - view.y) * k;
    view.s = next;
    applyView();
}
function actual() {
    zoomAt(stage.clientWidth / 2, stage.clientHeight / 2, 1 / view.s);
}
stage.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    const box = stage.getBoundingClientRect();
    zoomAt(ev.clientX - box.left, ev.clientY - box.top, Math.exp(-ev.deltaY * 0.0015));
}, { passive: false });
let drag = null;
stage.addEventListener("pointerdown", (ev) => {
    drag = { x: ev.clientX, y: ev.clientY, vx: view.x, vy: view.y };
    stage.setPointerCapture(ev.pointerId);
    stage.classList.add("dragging");
});
stage.addEventListener("pointermove", (ev) => {
    if (!drag) return;
    view.x = drag.vx + ev.clientX - drag.x;
    view.y = drag.vy + ev.clientY - drag.y;
    applyView();
});
const endDrag = () => { drag = null; stage.classList.remove("dragging"); };
stage.addEventListener("pointerup", endDrag);
stage.addEventListener("pointercancel", endDrag);
stage.addEventListener("dblclick", () => (Math.abs(view.s - 1) < 0.01 ? fit() : actual()));
window.addEventListener("resize", () => cur && fit());
$("fit").addEventListener("click", fit);
$("actual").addEventListener("click", actual);
$("dark").addEventListener("click", (ev) => {
    dark = !dark;
    stage.classList.toggle("dark", dark);
    ev.currentTarget.classList.toggle("on", dark);
    ev.currentTarget.setAttribute("aria-pressed", String(dark));
});
$("layers-open").addEventListener("click", (ev) => {
    layersEl.hidden = !layersEl.hidden;
    ev.currentTarget.setAttribute("aria-expanded", String(!layersEl.hidden));
    ev.currentTarget.classList.toggle("on", !layersEl.hidden);
    fit();
});
$("prev").addEventListener("click", () => index > 0 && showPage(index - 1));
$("next").addEventListener("click", () => index < pages.length - 1 && showPage(index + 1));
window.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowLeft" && index > 0) showPage(index - 1);
    else if (ev.key === "ArrowRight" && index < pages.length - 1) showPage(index + 1);
});

// ---------------------------------------------------------------------------------------------------- pages
async function showPage(i) {
    const page = pages[i];
    busy.hidden = false;
    try {
        if (!page.el) await page.load(page);
    } finally {
        busy.hidden = true;
    }
    index = i;
    cur = page;
    sheet.textContent = "";
    sheet.style.width = page.w + "px";
    sheet.style.height = page.h + "px";
    sheet.appendChild(page.el);
    fit();
    pagerEl.hidden = pages.length < 2;
    pageLabel.textContent = (i + 1) + " / " + pages.length + (page.label ? " " + page.label : "");
    $("prev").disabled = i === 0;
    $("next").disabled = i === pages.length - 1;
    const extra = page.extra || (layerTree ? layerTree.extra : "");
    info.textContent = `${Math.round(page.w)} x ${Math.round(page.h)} px` + (extra ? ", " + extra : "");
}

function mimeOf(u8) {
    if (u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4e && u8[3] === 0x47) return "image/png";
    if (u8[0] === 0xff && u8[1] === 0xd8) return "image/jpeg";
    if (u8[0] === 0x47 && u8[1] === 0x49 && u8[2] === 0x46) return "image/gif";
    if (u8[0] === 0x52 && u8[1] === 0x49 && u8[8] === 0x57 && u8[9] === 0x45) return "image/webp";
    return null;
}
function loadImage(u8, type) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(new Blob([u8], { type: type || mimeOf(u8) || "image/png" }));
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("The picture inside the file cannot be decoded."));
        img.src = url;
    });
}
async function imagePage(u8, label, extra) {
    const img = await loadImage(u8);
    if (!img.naturalWidth || !img.naturalHeight) throw new Error("The picture inside the file is empty.");
    return { label: label || "", w: img.naturalWidth, h: img.naturalHeight, el: img, extra: extra || "" };
}

// ---------------------------------------------------------------------------------------------------- zip helpers
function zipList(u8) {
    const list = [];
    unzipSync(u8, { filter: (f) => { list.push({ name: f.name, size: f.originalSize }); return false; } });
    return list;
}
function zipRead(u8, names) {
    const wanted = new Set(names);
    return unzipSync(u8, { filter: (f) => wanted.has(f.name) });
}
const IMAGE_EXT = /\.(png|jpe?g|webp|gif)$/i;
/** The best preview picture of a list of zip entries: the first rule that matches, the biggest file among its matches. */
function bestEntry(list, rules) {
    for (const rule of rules) {
        const found = list.filter((e) => rule.test(e.name) && IMAGE_EXT.test(e.name)).sort((a, b) => b.size - a.size);
        if (found.length) return found[0];
    }
    return null;
}
async function zipPreview(u8, rules, what) {
    const entry = bestEntry(zipList(u8), rules);
    if (!entry) throw new Error("This " + what + " file has no preview picture inside, so it cannot be shown.");
    return { pages: [await imagePage(zipRead(u8, [entry.name])[entry.name])] };
}

// ---------------------------------------------------------------------------------------------------- layers (PSD, OpenRaster)
const BLEND = {
    normal: "source-over", multiply: "multiply", screen: "screen", overlay: "overlay", darken: "darken", lighten: "lighten",
    "color dodge": "color-dodge", "color burn": "color-burn", "hard light": "hard-light", "soft light": "soft-light",
    difference: "difference", exclusion: "exclusion", hue: "hue", saturation: "saturation", color: "color", luminosity: "luminosity",
};
function blendOf(name) {
    return BLEND[String(name || "normal").replace(/^svg:/, "").replace(/-/g, " ")] || "source-over";
}
function newCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
}
/** Draw a list of layers (bottom to top) on ``ctx``: opacity, hidden flag, blend mode, groups. Masks and effects are not drawn. */
function drawLayers(ctx, layers, w, h) {
    for (const layer of layers) {
        if (layer.hidden) continue;
        const alpha = layer.opacity == null ? 1 : layer.opacity;
        if (layer.children) {
            const sub = newCanvas(w, h);
            drawLayers(sub.getContext("2d"), layer.children, w, h);
            ctx.globalAlpha = alpha;
            ctx.globalCompositeOperation = blendOf(layer.blendMode);
            ctx.drawImage(sub, 0, 0);
        } else if (layer.canvas || layer.img) {
            ctx.globalAlpha = alpha;
            ctx.globalCompositeOperation = blendOf(layer.blendMode);
            ctx.drawImage(layer.canvas || layer.img, layer.left || 0, layer.top || 0);
        }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
}
function countLayers(layers) {
    let n = 0;
    for (const layer of layers || []) n += layer.children ? countLayers(layer.children) : 1;
    return n;
}
function isBlank(canvas) {
    const probe = newCanvas(24, 24);
    const ctx = probe.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(canvas, 0, 0, 24, 24);
    const data = ctx.getImageData(0, 0, 24, 24).data;
    for (let i = 4; i < data.length; i += 4) {
        if (data[i] !== data[0] || data[i + 1] !== data[1] || data[i + 2] !== data[2] || data[i + 3] !== data[3]) return false;
    }
    return true;
}
/** The layer panel; unticking a layer draws the picture again from the layers (approximate). */
function buildLayerPanel(layers, redraw, count) {
    layersEl.textContent = "";
    const add = (list, host) => {
        for (const layer of [...list].reverse()) {
            const wrap = document.createElement("div");
            if (layer.children) wrap.className = "group";
            const label = document.createElement("label");
            const box = document.createElement("input");
            box.type = "checkbox";
            box.checked = !layer.hidden;
            box.addEventListener("change", () => { layer.hidden = !box.checked; redraw(); });
            const name = document.createElement("span");
            name.className = "name";
            name.textContent = layer.name || "(layer)";
            label.append(box, name);
            wrap.appendChild(label);
            if (layer.children) {
                const kids = document.createElement("div");
                kids.className = "children";
                add(layer.children, kids);
                wrap.appendChild(kids);
            }
            host.appendChild(wrap);
        }
    };
    add(layers, layersEl);
    const note = document.createElement("div");
    note.className = "note";
    note.textContent = "Showing or hiding a layer draws the picture again from the layers: blend modes are simplified and masks and effects are not applied.";
    layersEl.appendChild(note);
    $("layers-open").hidden = false;
    layerTree = { extra: count + (count === 1 ? " layer" : " layers") };
}

// ---------------------------------------------------------------------------------------------------- Photoshop
async function loadPsd(u8) {
    const big = u8.length > 150 * 1024 * 1024;
    const psd = agPsd.readPsd(u8, { skipLayerImageData: big, skipThumbnail: true });
    const w = psd.width, h = psd.height;
    if (!w || !h) throw new Error("The Photoshop file is empty.");
    if (w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_PIXELS) {
        throw new Error(`This picture is too large to draw here (${w} x ${h} px).`);
    }
    const total = countLayers(psd.children);
    let canvas = psd.canvas;
    let drawn = false;
    if (!canvas || (total && !big && isBlank(canvas))) {
        // saved without "Maximize Compatibility": the flat picture inside is empty, draw the layers instead
        if (!total || big) throw new Error("This Photoshop file has no flat picture inside (saved without \"Maximize Compatibility\"), so it cannot be shown.");
        canvas = newCanvas(w, h);
        drawLayers(canvas.getContext("2d"), psd.children, w, h);
        drawn = true;
    }
    const page = { label: "", w, h, el: canvas };
    if (total && !big) {
        buildLayerPanel(psd.children, () => {
            const ctx = canvas.getContext("2d");
            ctx.clearRect(0, 0, w, h);
            drawLayers(ctx, psd.children, w, h);
        }, total);
    }
    if (drawn) page.extra = "layers drawn without the flat picture";
    return { pages: [page] };
}

// ---------------------------------------------------------------------------------------------------- Illustrator (PDF)
async function loadPdfLike(u8) {
    const base = new URL(LIB + "cGRmanM/", document.baseURI).href;
    const pdfjs = await import(base + "pdf.min.mjs");
    // the frame has an opaque origin, so a real Worker cannot load the file: pdf.js runs its worker code in the page
    pdfjs.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
    // the PDF of an Illustrator file may start after some bytes: pdf.js needs the header near the start
    const start = new TextDecoder("latin1").decode(u8.subarray(0, 1024)).indexOf("%PDF");
    const doc = await pdfjs.getDocument({
        data: start > 0 ? u8.subarray(start) : u8, wasmUrl: base + "wasm/", isEvalSupported: false, enableXfa: false,
        useSystemFonts: true, verbosity: 0,
    }).promise;
    const out = [];
    for (let n = 1; n <= doc.numPages; n++) {
        out.push({
            label: "", w: 0, h: 0, vector: true,
            async load(p) {
                const page = await doc.getPage(n);
                const base1 = page.getViewport({ scale: 1 });
                const scale = Math.min(4, 3200 / Math.max(base1.width, base1.height));
                const vp = page.getViewport({ scale });
                const canvas = newCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
                const ctx = canvas.getContext("2d");
                ctx.fillStyle = "#ffffff";
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
                p.w = base1.width;
                p.h = base1.height;
                p.el = canvas;
            },
        });
    }
    return { pages: out };
}

// ---------------------------------------------------------------------------------------------------- SVG
async function loadSvg(u8, gz) {
    const text = strFromU8(gz ? gunzipSync(u8) : u8);
    const doc = new DOMParser().parseFromString(text, "image/svg+xml");
    const root = doc.documentElement;
    if (!root || root.localName !== "svg" || doc.querySelector("parsererror")) {
        throw new Error("This SVG file cannot be read (it may be damaged).");
    }
    const num = (v) => { const n = parseFloat(v); return v && !/%$/.test(v.trim()) && n > 0 ? n : 0; };
    let w = num(root.getAttribute("width")), h = num(root.getAttribute("height"));
    const vb = (root.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
    if ((!w || !h) && vb.length === 4 && vb[2] > 0 && vb[3] > 0) {
        w = w || (h ? (h * vb[2]) / vb[3] : vb[2]);
        h = h || (w * vb[3]) / vb[2];
    }
    w = w || 1000;
    h = h || 1000;
    root.setAttribute("width", String(w));
    root.setAttribute("height", String(h));
    if (vb.length !== 4 || vb.some(Number.isNaN)) root.setAttribute("viewBox", `0 0 ${w} ${h}`);
    const img = await loadImage(new TextEncoder().encode(new XMLSerializer().serializeToString(root)), "image/svg+xml");
    return { pages: [{ label: "", w, h, el: img, vector: true }] };
}

// ---------------------------------------------------------------------------------------------------- containers
async function loadSketch(u8) {
    const list = zipList(u8);
    const result = await zipPreview(u8, [/^previews\/preview\.png$/i, /preview/i], "Sketch");
    const count = list.filter((e) => /^pages\/.+\.json$/i.test(e.name)).length;
    if (count > 1) result.pages[0].extra = count + " pages (the preview shows the first)";
    return result;
}
async function loadXd(u8) {
    const list = zipList(u8);
    const renditions = list.filter((e) => /(^|\/)renditions?\/[^/]+\.(png|jpe?g|webp)$/i.test(e.name)).sort((a, b) => a.name.localeCompare(b.name));
    if (renditions.length) {
        const files = zipRead(u8, renditions.map((e) => e.name));
        const out = [];
        for (const [i, e] of renditions.entries()) out.push(await imagePage(files[e.name], "Artboard " + (i + 1)));
        return { pages: out };
    }
    return zipPreview(u8, [/^preview\.png$/i, /^thumbnail\.png$/i, /preview|thumbnail/i], "Adobe XD");
}
async function loadFig(u8) {
    const list = zipList(u8);
    const thumb = bestEntry(list, [/^thumbnail\.png$/i, /thumbnail|preview/i]);
    if (!thumb) throw new Error("This Figma file has no preview picture inside, so it cannot be shown.");
    const images = list.filter((e) => /(^|\/)images\/[^/]+$/.test(e.name) && e.size > 0 && e.size < 30 * 1024 * 1024).slice(0, 40);
    const files = zipRead(u8, [thumb.name, ...images.map((e) => e.name)]);
    const out = [await imagePage(files[thumb.name], "Preview")];
    for (const [i, e] of images.entries()) {
        const bytes = files[e.name];
        if (!mimeOf(bytes)) continue;
        try {
            out.push(await imagePage(bytes, "Image " + (i + 1)));
        } catch (_e) { /* an image the browser cannot decode is skipped */ }
    }
    return { pages: out };
}
async function loadKra(u8) {
    const list = zipList(u8);
    const result = await zipPreview(u8, [/^mergedimage\.png$/i, /^preview\.png$/i, /merged|preview/i], "Krita");
    const doc = list.find((e) => e.name === "maindoc.xml");
    if (doc) {
        const xml = strFromU8(zipRead(u8, ["maindoc.xml"])["maindoc.xml"]);
        const n = (xml.match(/<layer\s/g) || []).length;
        if (n) result.pages[0].extra = n + (n === 1 ? " layer" : " layers");
    }
    return result;
}
async function loadOra(u8) {
    const list = zipList(u8);
    if (!list.some((e) => e.name === "stack.xml")) return zipPreview(u8, [/^mergedimage\.png$/i, /thumbnail/i], "OpenRaster");
    const stack = new DOMParser().parseFromString(strFromU8(zipRead(u8, ["stack.xml"])["stack.xml"]), "application/xml");
    const root = stack.documentElement.querySelector("stack");
    const w = parseInt(stack.documentElement.getAttribute("w"), 10), h = parseInt(stack.documentElement.getAttribute("h"), 10);
    if (!root || !w || !h) throw new Error("This OpenRaster file cannot be read (it may be damaged).");
    if (w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_PIXELS) throw new Error(`This picture is too large to draw here (${w} x ${h} px).`);
    const sources = [...stack.querySelectorAll("layer")].map((n) => n.getAttribute("src")).filter(Boolean);
    const files = zipRead(u8, sources);
    const build = async (node) => {
        const out = [];
        // in stack.xml the first child is the top layer: the list of the viewer goes from bottom to top
        for (const child of [...node.children].reverse()) {
            const hidden = child.getAttribute("visibility") === "hidden";
            const opacity = child.getAttribute("opacity") == null ? 1 : parseFloat(child.getAttribute("opacity"));
            const blendMode = child.getAttribute("composite-op") || "normal";
            const name = child.getAttribute("name") || "";
            if (child.localName === "stack") {
                out.push({ name: name || "Group", hidden, opacity, blendMode, children: await build(child) });
            } else if (child.localName === "layer" && files[child.getAttribute("src")]) {
                let img = null;
                try { img = await loadImage(files[child.getAttribute("src")]); } catch (_e) { /* a bad layer is left out */ }
                out.push({ name, hidden, opacity, blendMode, img, left: parseInt(child.getAttribute("x") || "0", 10), top: parseInt(child.getAttribute("y") || "0", 10) });
            }
        }
        return out;
    };
    const layers = await build(root);
    const canvas = newCanvas(w, h);
    const redraw = () => {
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, w, h);
        drawLayers(ctx, layers, w, h);
    };
    redraw();
    const total = countLayers(layers);
    if (total) buildLayerPanel(layers, redraw, total);
    return { pages: [{ label: "", w, h, el: canvas }] };
}

// ---------------------------------------------------------------------------------------------------- binary containers
function findBytes(u8, pattern, from) {
    const first = pattern[0], n = pattern.length, last = u8.length - n;
    outer: for (let i = from || 0; i <= last; i++) {
        if (u8[i] !== first) continue;
        for (let j = 1; j < n; j++) if (u8[i + j] !== pattern[j]) continue outer;
        return i;
    }
    return -1;
}
const ascii = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
/** InDesign: the XMP of the document holds JPEG thumbnails (xmpGImg:image, base64). */
async function loadIndd(u8) {
    const open = ascii("<x:xmpmeta"), close = ascii("</x:xmpmeta>");
    const found = [];
    for (let from = 0; found.length < 6;) {
        const a = findBytes(u8, open, from);
        if (a < 0) break;
        const b = findBytes(u8, close, a);
        if (b < 0) break;
        found.push(new TextDecoder("latin1").decode(u8.subarray(a, b + close.length)));
        from = b + close.length;
    }
    let best = null;
    for (const xmp of found) {
        for (const m of xmp.matchAll(/<xmpGImg:image>([\s\S]*?)<\/xmpGImg:image>/g)) {
            const b64 = m[1].replace(/&#xA;|&#10;|&#xD;|\s/g, "");
            if (!best || b64.length > best.length) best = b64;
        }
    }
    if (!best) throw new Error("This InDesign file has no preview picture inside, so it cannot be shown.");
    const bin = atob(best);
    return { pages: [await imagePage(Uint8Array.from(bin, (c) => c.charCodeAt(0)))] };
}
/** The biggest PNG found inside a binary file (Affinity, Clip Studio): the preview the application saved. */
async function loadScan(u8, what) {
    const sig = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    const view32 = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let best = null;
    for (let from = 0, tries = 0; tries < 60; tries++) {
        const start = findBytes(u8, sig, from);
        if (start < 0) break;
        from = start + 8;
        let pos = start + 8, w = 0, h = 0, end = -1;
        while (pos + 12 <= u8.length) {
            const len = view32.getUint32(pos), type = String.fromCharCode(u8[pos + 4], u8[pos + 5], u8[pos + 6], u8[pos + 7]);
            if (type === "IHDR") { w = view32.getUint32(pos + 8); h = view32.getUint32(pos + 12); }
            pos += 12 + len;
            if (type === "IEND") { end = pos; break; }
            if (!/^[A-Za-z]{4}$/.test(type) || len > u8.length) break;
        }
        if (end > 0 && w >= 48 && h >= 48 && (!best || w * h > best.w * best.h)) best = { w, h, bytes: u8.subarray(start, end) };
    }
    if (!best) throw new Error("This " + what + " file has no preview picture inside, so it cannot be shown.");
    return { pages: [await imagePage(best.bytes)] };
}

// ---------------------------------------------------------------------------------------------------- entry
const KINDS = {
    psd: loadPsd, psb: loadPsd, ai: loadPdfLike,
    svg: (u8) => loadSvg(u8, false), svgz: (u8) => loadSvg(u8, true),
    sketch: loadSketch, xd: loadXd, fig: loadFig, kra: loadKra, ora: loadOra,
    procreate: (u8) => zipPreview(u8, [/QuickLook\/Thumbnail\.png$/i, /thumbnail|preview/i], "Procreate"),
    cdr: (u8) => zipPreview(u8, [/previews?\/.*\.(png|jpe?g)$/i, /thumbnail|preview/i], "CorelDRAW"),
    indd: loadIndd, indt: loadIndd,
    afdesign: (u8) => loadScan(u8, "Affinity"), afphoto: (u8) => loadScan(u8, "Affinity"), afpub: (u8) => loadScan(u8, "Affinity"),
    clip: (u8) => loadScan(u8, "Clip Studio"),
};

window.addEventListener("message", async (ev) => {
    const data = ev.data;
    if (ev.source !== window.parent || !data || data.source !== SOURCE + "_parent" || data.type !== "load") return;
    try {
        const handler = KINDS[data.kind];
        if (!handler) throw new Error("This kind of file is not supported: " + data.kind);
        const result = await handler(new Uint8Array(data.buffer));
        pages = result.pages;
        await showPage(0);
        send({ type: "rendered", stats: { pages: pages.length, w: Math.round(cur.w), h: Math.round(cur.h) } });
    } catch (e) {
        fail(e);
    }
});
send({ type: "ready" });
