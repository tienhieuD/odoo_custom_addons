"""Makes voyage.ai: a PDF-compatible Illustrator-style file (the file starts with a PDF, as Illustrator writes it with
"Create PDF Compatible File") from the vector map voyage.svg, printed to PDF by Chromium with a title page.
Needs: pip install playwright (and a Chromium). Run: python make_ai.py OUTDIR"""
import sys
from playwright.sync_api import sync_playwright
out = sys.argv[1]
svg = open(out + "/voyage.svg", encoding="utf-8").read()
import re
svg = re.sub(r'(width|height)="[^"]*"', "", svg, count=2)  # sized by the page, from the viewBox
html = f"""<html><body style="margin:0;font-family:Helvetica,Arial,sans-serif">
<div style="width:1600px;height:1000px;background:#f3ede0;position:relative;overflow:hidden">
  <div style="position:absolute;left:60px;top:40px;color:#14213d;font-size:56px;font-weight:700">World at a glance</div>
  <div style="position:absolute;left:62px;top:116px;color:#5c6784;font-size:24px">Equirectangular map, vector artwork (public domain)</div>
  <div style="position:absolute;left:60px;top:170px;width:1480px;box-shadow:0 6px 24px rgba(20,33,61,.25)">{svg.replace("<svg", '<svg style="display:block;width:1480px;height:auto"', 1)}</div>
</div></body></html>"""
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1600, "height": 1000})
    pg.set_content(html); pg.wait_for_timeout(1500)
    pg.pdf(path=out + "/voyage.ai", width="1600px", height="1000px", print_background=True, page_ranges="1")
print("voyage.ai written")
