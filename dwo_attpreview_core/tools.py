# -*- coding: utf-8 -*-
# Copyright 2026 Duotek. Licensed under the GNU Lesser General Public License v3.0 (LGPL-3).
"""Helpers shared by engine modules (safe XML, zip limits, HTML escaping)."""
import base64
import html
import io
import zipfile

import mimetypes
import os

from lxml import etree

from odoo.exceptions import UserError
from odoo.http import content_disposition, request
from odoo.modules.module import get_module_resource

MAX_ZIP_ENTRIES = 5000
MAX_ZIP_UNCOMPRESSED = 200 * 1024 * 1024
MAX_ZIP_RATIO = 200


def esc(text):
    return html.escape(text if isinstance(text, str) else str(text or ""), quote=True)


def safe_xml(data):
    """Parse XML with entities, DTD loading and network disabled (XXE safe)."""
    parser = etree.XMLParser(resolve_entities=False, no_network=True, load_dtd=False,
                             dtd_validation=False, huge_tree=False, remove_pis=True)
    try:
        return etree.fromstring(data, parser)
    except etree.XMLSyntaxError:
        raise UserError("The file is corrupted (invalid XML).")


def open_zip(content):
    """Open a zip file, refusing zip bombs (entry count, total size, ratio)."""
    try:
        zf = zipfile.ZipFile(io.BytesIO(content))
    except zipfile.BadZipFile:
        raise UserError("The file is corrupted (not a valid zip).")
    infos = zf.infolist()
    total = sum(i.file_size for i in infos)
    packed = sum(i.compress_size for i in infos) or 1
    if len(infos) > MAX_ZIP_ENTRIES or total > MAX_ZIP_UNCOMPRESSED or (total / packed > MAX_ZIP_RATIO and total > 10 * 1024 * 1024):
        raise UserError("The archive looks unsafe (too large or too many entries).")
    return zf


def read_zip_member(zf, name, limit=20 * 1024 * 1024):
    try:
        info = zf.getinfo(name)
    except KeyError:
        return None
    if info.file_size > limit:
        raise UserError("An inner file is too large to preview.")
    return zf.read(info)


def table_html(rows, header=False, max_rows=2000, max_cols=100):
    out = ["<table border='1' cellspacing='0' cellpadding='3' style='border-collapse:collapse;font-family:sans-serif;font-size:13px'>"]
    for i, row in enumerate(rows[:max_rows]):
        tag = "th" if header and i == 0 else "td"
        out.append("<tr>" + "".join("<%s>%s</%s>" % (tag, esc(c), tag) for c in row[:max_cols]) + "</tr>")
    out.append("</table>")
    if len(rows) > max_rows:
        out.append("<p><i>Showing the first %d rows of %d.</i></p>" % (max_rows, len(rows)))
    return "".join(out)


def att_raw(attachment):
    """The bytes of an attachment. Odoo 13 has no ``ir.attachment.raw`` (it appears in 14): ``datas`` is base64."""
    return base64.b64decode(attachment.datas or b"")


def file_path(path):
    """Odoo 14 has no ``odoo.tools.file_path``: the absolute path of ``<module>/<dir>/<file>`` (an addon file)."""
    module, _, rest = path.partition("/")
    full = get_module_resource(module, *rest.split("/")) if rest else False
    if not full:
        raise FileNotFoundError("File not found: %s" % path)
    return full


# --- responses (Odoo 15: there is no http.Stream, the responses are built by hand) ---------------------------------
EXTRA_MIMETYPES = {".wasm": "application/wasm", ".mjs": "text/javascript", ".js": "text/javascript",
                   ".json": "application/json", ".css": "text/css", ".html": "text/html"}


def data_response(data, mimetype, name=None, as_attachment=False, max_age=None, public=False):
    """A response with ``data`` (bytes): the part of what ``http.Stream(type="data")`` does in Odoo 16+."""
    # like http.Stream (Odoo 16+) and /web/content: the browser must not guess the type, nothing may run from the file
    headers = [("Content-Type", mimetype), ("Content-Length", str(len(data))),
               ("X-Content-Type-Options", "nosniff"), ("Content-Security-Policy", "default-src 'none'")]
    if name or as_attachment:
        headers.append(("Content-Disposition", content_disposition(name or "file") if as_attachment
                        else content_disposition(name).replace("attachment", "inline", 1)))
    headers.append(("Cache-Control", ("%s, max-age=%d" % ("public" if public else "private", max_age)) if max_age else "no-cache"))
    return request.make_response(data, headers=headers)


def static_response(module_path, max_age=86400):
    """The file ``module_path`` (``<module>/static/...``) as a response, with its MIME type (``application/wasm``
    for .wasm). Raises ``FileNotFoundError`` / ``ValueError`` / ``OSError`` like ``http.Stream.from_path``."""
    path = file_path(module_path)
    if not os.path.isfile(path):
        raise FileNotFoundError(module_path)
    ext = os.path.splitext(path)[1].lower()
    mimetype = EXTRA_MIMETYPES.get(ext) or mimetypes.guess_type(path)[0] or "application/octet-stream"
    with open(path, "rb") as f:
        data = f.read()
    return data_response(data, mimetype, max_age=max_age, public=True)


def text_response(text, status):
    """A plain-text answer with a status (Odoo 15: ``make_response`` takes no ``status``)."""
    response = request.make_response(text, headers=[("Content-Type", "text/plain")])
    response.status_code = status
    return response
