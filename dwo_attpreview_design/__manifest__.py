# -*- coding: utf-8 -*-
# Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
{
    "name": "Secure Design Preview: PSD, AI, SVG, Sketch, XD, Figma",
    "version": "18.0.1.0.0",
    "live_test_url": "https://demo-attpreview.duotek.io.vn",
    "summary": "Preview design files in Odoo without downloading: Photoshop layers, Illustrator, SVG, Sketch, Adobe XD, Figma, Krita, OpenRaster, Procreate, CorelDRAW, InDesign, Affinity. Files never leave your Odoo server. Keywords: psd preview, photoshop preview, preview psd, ai preview, illustrator preview, svg viewer, sketch file preview, figma file preview, xd preview, design file viewer, preview design files, attachment preview.",
    "description": "Engine for Secure Attachment Preview (dwo_attpreview_core). Opens design files from the chatter and from file fields in a large dialog with pan, zoom, fit and, for layered files, a layer list. Photoshop (PSD, PSB) files show their picture and layers; Illustrator (AI) files with PDF compatibility, SVG and OpenRaster files are drawn in full; Sketch, Adobe XD, Figma, Krita, Procreate, CorelDRAW, InDesign, Affinity and Clip Studio files show the preview picture the application saved inside the file. Everything runs in the browser, in a sandboxed iframe with no network access (libraries bundled: ag-psd, fflate, pdf.js); nothing is uploaded to any service and the server needs no extra package. Size limits in Settings.",
    "author": "DuoTEK",
    "website": "https://duotek.io.vn",
    "support": "hello@duotek.io.vn",
    "category": "Productivity/Documents",
    "depends": ["dwo_attpreview_core", "dwo_attpreview_webgl"],
    "data": ["views/res_config_settings_views.xml"],
    "price": 40,
    "assets": {
        "web.assets_backend": ["dwo_attpreview_design/static/src/js/*.js"],
        "web.assets_tests": ["dwo_attpreview_design/static/tests/tours/*.js"],
    },
    "currency": "EUR",
    "images": ["static/description/banner.png"],
    "application": False,
    "installable": True,
    "auto_install": False,
    "license": "OPL-1",
}
