# -*- coding: utf-8 -*-
# Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
from odoo import models
from odoo.exceptions import UserError

ZIP_MAGIC = b"PK\x03\x04"
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
INDD_MAGIC = bytes.fromhex("0606edf5d81d46e5bd31efe7fe74b71d")

# files that are a ZIP archive: the viewer reads a picture inside (a preview, the artboards or the layers)
ZIP_KINDS = ("sketch", "xd", "fig", "kra", "ora", "procreate", "cdr")
# files that hold a preview picture somewhere inside a binary container: the viewer looks for it
SCAN_KINDS = ("afdesign", "afphoto", "afpub", "clip")


class AttPreviewDesignEngine(models.AbstractModel):
    """Design files, read in the browser (a sandboxed frame, no network). The server only checks that the file starts
    like the format it claims to be; it decodes nothing. The viewer shows the full picture when the format allows it
    (Photoshop layers, vector art, PDF-based Illustrator files) and the preview that the application saved inside the
    file for the others (Sketch, Adobe XD, Figma, Affinity, ...)."""

    _name = "dwo.attpreview.engine.design"
    _inherit = "dwo.attpreview.engine"
    _description = "Attachment Preview: design files"

    _dwo_engine_code = "design"
    _dwo_engine_label = "Design files (PSD, AI, SVG, Sketch, XD, Figma, ...)"
    _dwo_engine_extensions = (
        "psd", "psb", "ai", "svg", "svgz", "sketch", "xd", "fig", "kra", "ora", "procreate", "cdr", "indd", "indt",
        "afdesign", "afphoto", "afpub", "clip",
    )
    _dwo_engine_output = "text"
    _dwo_engine_priority = 10
    _dwo_engine_size_groups = (
        ("design_psd", ("psd", "psb"), 200),
        ("design_vector", ("ai", "svg", "svgz"), 50),
        ("design_other", ("sketch", "xd", "fig", "kra", "ora", "procreate", "cdr", "indd", "indt",
                          "afdesign", "afphoto", "afpub", "clip"), 100),
    )

    def _dwo_render(self, content, filename):
        if not content:
            raise UserError(self.env._("The file is empty."))
        ext = filename.rsplit(".", 1)[-1].lower() if "." in (filename or "") else ""
        if ext in ("psd", "psb"):
            if not content.startswith(b"8BPS"):
                raise UserError(self.env._("This is not a valid Photoshop file (it may be damaged)."))
        elif ext == "ai":
            if b"%PDF" not in content[:1024]:
                raise UserError(self.env._(
                    "This Illustrator file was saved without PDF compatibility, so it cannot be shown. "
                    "Save it again with \"Create PDF Compatible File\" ticked, or export it to PDF or SVG."))
        elif ext == "svg":
            if b"<svg" not in content[:65536]:
                raise UserError(self.env._("This is not a valid SVG file."))
        elif ext == "svgz":
            if not content.startswith(b"\x1f\x8b"):
                raise UserError(self.env._("This is not a valid compressed SVG file."))
        elif ext in ZIP_KINDS:
            if not content.startswith(ZIP_MAGIC):
                if ext == "fig" and content[:9] in (b"fig-kiwi\x00", b"fig-kiwi", b"fig-jam."):
                    raise UserError(self.env._(
                        "This Figma file has no preview picture inside. Open it in Figma and save it again, "
                        "or export the frames as PNG or SVG."))
                raise UserError(self.env._("This is not a valid %s file (it may be damaged).", ext.upper()))
        elif ext in ("indd", "indt"):
            if not content.startswith(INDD_MAGIC):
                raise UserError(self.env._("This is not a valid InDesign file (it may be damaged)."))
        elif ext in SCAN_KINDS:
            if ext == "clip" and not content.startswith(b"CSFCHUNK"):
                raise UserError(self.env._("This is not a valid Clip Studio file (it may be damaged)."))
            if PNG_MAGIC not in content:
                raise UserError(self.env._("This file has no preview picture inside, so it cannot be shown."))
        return {"type": "text", "data": ext}
