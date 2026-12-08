"""Builds the sample design files of this module (tests/files and the demo): a fictional poster "NORTHWIND" drawn in
layers, saved as OpenRaster, Krita, Sketch, Adobe XD, Figma, Procreate, CorelDRAW, Illustrator (PDF), SVG, InDesign and
Affinity / Clip Studio style files. The PSD is made by make_psd.mjs from the layer pictures written here.
Needs: pip install pillow reportlab.  Run: python make_samples.py OUTDIR  (then: node make_psd.mjs OUTDIR)
These are small stand-ins that follow the container layout of each format: not files made by the real applications."""
import base64, io, json, os, sys, zipfile
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT = sys.argv[1]
os.makedirs(OUT + "/layers", exist_ok=True)
W, H = 1920, 1280
S = 2  # supersampling for smooth edges
FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
FONT2 = "/System/Library/Fonts/Supplemental/Arial.ttf"


def canvas(): return Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
def done(img): return img.resize((W, H), Image.LANCZOS)
def sc(pts): return [(x * S, y * S) for x, y in pts]


def gradient(top, bottom):
    img = Image.new("RGBA", (1, H), (0, 0, 0, 255))
    for y in range(H):
        t = y / (H - 1)
        img.putpixel((0, y), tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)) + (255,))
    return img.resize((W, H))


import random
from PIL import ImageOps
Image.MAX_IMAGE_PIXELS = None
ASSETS = sys.argv[2]  # pillars.jpg, earth.jpg, worldmap.svg (see SOURCES.md)
layers = {}


def cover(img, w, h, cx=0.5, cy=0.5):
    """Scale ``img`` to cover w x h, centred on (cx, cy) in fractions of the image."""
    r = max(w / img.width, h / img.height)
    img = img.resize((int(img.width * r) + 1, int(img.height * r) + 1), Image.LANCZOS)
    x = min(max(int(img.width * cx - w / 2), 0), img.width - w)
    y = min(max(int(img.height * cy - h / 2), 0), img.height - h)
    return img.crop((x, y, x + w, y + h))


# photo of the Pillars of Creation (NASA/ESA Hubble, public domain)
layers["nebula photo"] = cover(Image.open(ASSETS + "/pillars.jpg").convert("RGB"), W, H, 0.5, 0.45).convert("RGBA")
# dark gradient so the text stays readable (left side)
im = Image.new("RGBA", (W, H))
px = im.load()
for x in range(W):
    a = int(215 * max(0.0, 1 - x / (W * 0.78)) ** 1.3)
    for y in range(H):
        px[x, y] = (6, 10, 28, a)
layers["shade"] = im
# Earth seen from Apollo 17 (NASA, public domain), cut as a disc with a soft glow
earth = Image.open(ASSETS + "/earth.jpg").convert("RGB")
side = 420
earth = earth.crop((250, 250, 2750, 2750)).resize((side * S, side * S), Image.LANCZOS)
mask = Image.new("L", earth.size, 0)
ImageDraw.Draw(mask).ellipse([0, 0, earth.width - 1, earth.height - 1], fill=255)
im = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
cx, cy = 1400, 560
glow = Image.new("RGBA", im.size, (0, 0, 0, 0))
ImageDraw.Draw(glow).ellipse([(cx - side / 2 - 26) * S, (cy - side / 2 - 26) * S, (cx + side / 2 + 26) * S, (cy + side / 2 + 26) * S], fill=(120, 190, 255, 90))
im = Image.alpha_composite(im, glow.filter(ImageFilter.GaussianBlur(24 * S)))
disc = Image.new("RGBA", earth.size); disc.paste(earth, (0, 0), mask)
im.paste(disc, (int((cx - side / 2) * S), int((cy - side / 2) * S)), disc)
layers["earth"] = done(im)
# type
im = canvas(); d = ImageDraw.Draw(im)
d.text((110 * S, 150 * S), "MISSION  /  2027", font=ImageFont.truetype(FONT, 34 * S), fill=(255, 196, 120, 255))
d.text((104 * S, 215 * S), "THE LONG", font=ImageFont.truetype(FONT, 168 * S), fill=(255, 255, 255, 255))
d.text((104 * S, 395 * S), "WAY HOME", font=ImageFont.truetype(FONT, 168 * S), fill=(255, 255, 255, 255))
layers["title"] = done(im)
im = canvas(); d = ImageDraw.Draw(im)
f2 = ImageFont.truetype(FONT2, 38 * S)
for i, line in enumerate(("Seven thousand light years from the planet that", "made us, a new crew learns what home really means.")):
    d.text((110 * S, (640 + i * 56) * S), line, font=f2, fill=(222, 232, 255, 255))
d.rounded_rectangle([110 * S, 790 * S, 470 * S, 868 * S], radius=39 * S, fill=(255, 176, 66, 255))
d.text((148 * S, 806 * S), "WATCH TRAILER", font=ImageFont.truetype(FONT, 34 * S), fill=(18, 20, 44, 255))
layers["call to action"] = done(im)
# footer strip with the credits
im = canvas(); d = ImageDraw.Draw(im)
d.rectangle([0, (H - 150) * S, W * S, H * S], fill=(6, 10, 28, 235))
f3 = ImageFont.truetype(FONT, 26 * S)
for i, (k, v) in enumerate((("DIRECTED BY", "Mira Okafor"), ("MUSIC", "Anders Lund"), ("IN CINEMAS", "14 October"), ("RATED", "PG-13"))):
    x = (110 + i * 280) * S
    d.text((x, (H - 112) * S), k, font=ImageFont.truetype(FONT2, 20 * S), fill=(140, 160, 210, 255))
    d.text((x, (H - 80) * S), v, font=f3, fill=(255, 255, 255, 255))
layers["credits"] = done(im)
# hidden helper layer: a guide grid
im = canvas(); d = ImageDraw.Draw(im)
for x in range(0, W, 120): d.line([(x * S, 0), (x * S, H * S)], fill=(0, 255, 220, 110), width=S)
for y in range(0, H, 120): d.line([(0, y * S), (W * S, y * S)], fill=(0, 255, 220, 110), width=S)
layers["guides"] = done(im)

for k, v in layers.items():
    v.save(f"{OUT}/layers/{k.replace(' ', '_')}.png")

ORDER = ["nebula photo", "shade", "earth", "title", "call to action", "credits", "guides"]
KEY = lambda k: k.replace(" ", "_")
flat = Image.new("RGBA", (W, H))
for k in ORDER:
    if k != "guides":
        flat = Image.alpha_composite(flat, layers[k])
flat.save(f"{OUT}/poster.png")

layers_full = layers
if os.environ.get("SMALL"):  # small files for the tests: the same layers at a quarter of the size
    W, H = W // 4, H // 4
    layers = {k: v.resize((W, H), Image.LANCZOS) for k, v in layers.items()}
    flat = flat.resize((W, H), Image.LANCZOS)
    for k, v in layers.items():
        v.save(f"{OUT}/layers/{KEY(k)}.png")
    flat.save(f"{OUT}/poster.png")


def png(img):
    b = io.BytesIO(); img.save(b, "PNG", optimize=True); return b.getvalue()


def zipf(path, files, first=None):
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in files:
            z.writestr(name, data)


thumb = flat.resize((min(480, W), min(320, H)), Image.LANCZOS)
# the phone artboard: its own layout (not a crop of the poster)
MW, MH = 540, 960
mimg = cover(layers_full["nebula photo"].convert("RGB"), MW * 2, MH * 2, 0.62, 0.5).convert("RGBA")
shade = Image.new("RGBA", mimg.size)
sp = shade.load()
for y in range(mimg.height):
    a = int(235 * min(1.0, max(0.0, (y / mimg.height - 0.28) / 0.6)) ** 1.1)
    for x in range(mimg.width):
        sp[x, y] = (6, 10, 28, a)
mimg = Image.alpha_composite(mimg, shade)
md = ImageDraw.Draw(mimg)
fb, fr = (lambda n: ImageFont.truetype(FONT, n * 2)), (lambda n: ImageFont.truetype(FONT2, n * 2))
md.text((40 * 2, 420 * 2), "MISSION  /  2027", font=fb(20), fill=(255, 196, 120, 255))
md.text((38 * 2, 452 * 2), "THE LONG", font=fb(76), fill=(255, 255, 255, 255))
md.text((38 * 2, 532 * 2), "WAY HOME", font=fb(76), fill=(255, 255, 255, 255))
md.text((40 * 2, 650 * 2), "Seven thousand light years from the", font=fr(22), fill=(222, 232, 255, 255))
md.text((40 * 2, 680 * 2), "planet that made us, a new crew learns", font=fr(22), fill=(222, 232, 255, 255))
md.text((40 * 2, 710 * 2), "what home really means.", font=fr(22), fill=(222, 232, 255, 255))
md.rounded_rectangle([40 * 2, 780 * 2, 340 * 2, 840 * 2], radius=30 * 2, fill=(255, 176, 66, 255))
md.text((72 * 2, 794 * 2), "WATCH TRAILER", font=fb(24), fill=(18, 20, 44, 255))
md.text((40 * 2, 888 * 2), "IN CINEMAS  14 OCTOBER", font=fb(18), fill=(140, 160, 210, 255))
mobile = mimg.resize((MW, MH), Image.LANCZOS)
if W != 1920:
    mobile = mobile.resize((MW * W // 1920, MH * W // 1920), Image.LANCZOS)

# --- OpenRaster: nested stack, one hidden layer
def ora_layer(name, key, vis="visible", op="1.0", comp="svg:src-over"):
    return f'<layer name="{name}" src="data/{KEY(key)}.png" x="0" y="0" opacity="{op}" visibility="{vis}" composite-op="{comp}"/>'
stack = (f'<?xml version="1.0" encoding="UTF-8"?><image w="{W}" h="{H}" version="0.0.3"><stack>'
         + ora_layer("Guides", "guides", "hidden")
         + ora_layer("Credits", "credits")
         + '<stack name="Typography" opacity="1.0" visibility="visible">' + ora_layer("Call to action", "call to action") + ora_layer("Title", "title") + '</stack>'
         + ora_layer("Earth", "earth") + ora_layer("Shade", "shade", op="0.9") + ora_layer("Nebula photo", "nebula photo")
         + '</stack></image>')
zipf(f"{OUT}/voyage.ora", [("mimetype", "image/openraster"), ("stack.xml", stack), ("mergedimage.png", png(flat)), ("Thumbnails/thumbnail.png", png(thumb))]
     + [(f"data/{KEY(k)}.png", png(layers[k])) for k in ORDER])

# --- Krita
maindoc = (f'<?xml version="1.0" encoding="UTF-8"?><DOC xmlns="http://www.calligra.org/DTD/krita" syntaxVersion="2.0"><IMAGE name="voyage" width="{W}" height="{H}" colorspacename="RGBA">'
           '<layers>' + "".join(f'<layer name="{k}" nodetype="paintlayer" visible="1" opacity="255"/>' for k in ORDER) + '</layers></IMAGE></DOC>')
zipf(f"{OUT}/voyage.kra", [("mimetype", "application/x-krita"), ("maindoc.xml", maindoc), ("documentinfo.xml", "<document-info/>"),
                           ("mergedimage.png", png(flat)), ("preview.png", png(thumb))])

# --- Sketch (two pages; the preview shows the first)
zipf(f"{OUT}/voyage.sketch", [("meta.json", json.dumps({"version": 144, "app": "com.bohemiancoding.sketch3"})), ("user.json", "{}"),
                              ("document.json", json.dumps({"_class": "document", "pages": [{"_ref": "pages/A1", "_class": "MSJSONFileReference"}, {"_ref": "pages/B2", "_class": "MSJSONFileReference"}]})),
                              ("pages/A1.json", json.dumps({"_class": "page", "name": "Poster"})), ("pages/B2.json", json.dumps({"_class": "page", "name": "Mobile"})),
                              ("previews/preview.png", png(flat.resize((min(960, W), min(640, H)), Image.LANCZOS)))])

# --- Adobe XD (artboard renditions)
zipf(f"{OUT}/voyage.xd", [("mimetype", "application/vnd.adobe.sparkler.project+dcx"), ("manifest", json.dumps({"type": "application/vnd.adobe.sparkler.project+dcx"})),
                          ("preview.png", png(thumb)), ("thumbnail.png", png(thumb.resize((240, 160)))),
                          ("renditions/artboard-1.png", png(flat.resize((min(1280, W), min(853, H)), Image.LANCZOS))), ("renditions/artboard-2.png", png(mobile))])

# --- Figma (.fig is a zip with a binary canvas, a thumbnail and the images used)
zipf(f"{OUT}/voyage.fig", [("canvas.fig", b"fig-kiwi\x00\x00\x00\x00" + os.urandom(2000)), ("meta.json", json.dumps({"version": 1, "file_name": "The long way home"})),
                           ("thumbnail.png", png(flat.resize((min(800, W), min(533, H)), Image.LANCZOS))),
                           ("images/9f2c41d0a1b7", png(layers["earth"].crop((W * 1100 // 1920, H * 280 // 1280, W * 1700 // 1920, H * 840 // 1280)))), ("images/c71e08b3d4aa", png(layers["nebula photo"].resize((960, 640), Image.LANCZOS)))])

# --- Procreate / CorelDRAW (X4+ is a zip) containers
zipf(f"{OUT}/voyage.procreate", [("Document.archive", os.urandom(1500)), ("QuickLook/Thumbnail.png", png(flat.resize((min(960, W), min(640, H)), Image.LANCZOS)))])
zipf(f"{OUT}/voyage.cdr", [("metadata/metadata.xml", "<metadata/>"), ("content/riffData.cdr", b"RIFF" + os.urandom(3000)), ("previews/thumbnail.png", png(flat.resize((min(960, W), min(640, H)), Image.LANCZOS)))])

# --- InDesign: the signature, filler, and an XMP packet with a JPEG thumbnail
jpg = io.BytesIO(); flat.convert("RGB").resize((256, 171), Image.LANCZOS).save(jpg, "JPEG", quality=85)
b64 = base64.b64encode(jpg.getvalue()).decode()
chunks = "&#xA;".join(b64[i:i + 76] for i in range(0, len(b64), 76))
xmp = ('<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">'
       '<rdf:Description xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:xmpGImg="http://ns.adobe.com/xap/1.0/g/img/"><xmp:Thumbnails><rdf:Alt><rdf:li rdf:parseType="Resource">'
       f'<xmpGImg:format>JPEG</xmpGImg:format><xmpGImg:width>256</xmpGImg:width><xmpGImg:height>171</xmpGImg:height><xmpGImg:image>{chunks}</xmpGImg:image>'
       '</rdf:li></rdf:Alt></xmp:Thumbnails></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>')
open(f"{OUT}/voyage.indd", "wb").write(bytes.fromhex("0606edf5d81d46e5bd31efe7fe74b71d") + b"InDesign Document" + os.urandom(4000) + xmp.encode() + os.urandom(3000))

# --- Affinity and Clip Studio style binary containers with the preview PNG inside
big = png(flat.resize((min(960, W), min(640, H)), Image.LANCZOS))
open(f"{OUT}/voyage.afdesign", "wb").write(b"\x00\xffKA\x01\x00\x00\x00" + os.urandom(3000) + png(thumb.resize((32, 21))) + os.urandom(1000) + big + os.urandom(2000))
open(f"{OUT}/voyage.clip", "wb").write(b"CSFCHUNK" + os.urandom(2500) + big + os.urandom(1500))

# --- SVG and Illustrator: the real vector map (Wikimedia Commons, public domain); see make_ai.py for the .ai
import shutil
shutil.copy(ASSETS + "/worldmap.svg", f"{OUT}/voyage.svg")
print("written to", OUT)
