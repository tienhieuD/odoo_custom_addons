# -*- coding: utf-8 -*-
# Copyright 2026 Duotek. Licensed under the GNU Lesser General Public License v3.0 (LGPL-3).
{
    "name": "Secure Attachment Preview",
    "version": "13.0.1.3.1",
    "live_test_url": "https://demo-attpreview.duotek.io.vn",
    "summary": "Preview attachments and file fields in a large popup: PDF, images, video, audio. Keywords: attachment preview, preview attachment, file preview, preview file, document preview, pdf preview, preview pdf, pdf viewer, image preview, video preview, binary field preview, attachment viewer, preview without download.",
    "description": "Core of the Attachment Preview family. Opens PDF, images, video and audio in a large preview dialog from the chatter and from file fields (binary, many2many_binary, attachment lists, kanban and many2one). Files that cannot be previewed show a short notice with a Download button. Provides the engine registry, render cache (lazy, auto-cleaned), access-checked controller and a Settings page where engine modules are ticked to be installed. No CDN, no external service: nothing is sent outside your server.",
    "author": "DuoTEK",
    "website": "https://duotek.io.vn",
    "support": "hello@duotek.io.vn",
    "category": "Productivity/Documents",
    "depends": ["base", "web", "mail"],
    "data": [
        "views/assets.xml",
        "security/ir.model.access.csv",
        "data/ir_cron.xml",
        "views/res_config_settings_views.xml",
    ],
    "qweb": ["static/src/xml/attachment_preview.xml", "static/src/xml/dialog14.xml", "static/src/xml/engine_boolean.xml", "static/src/xml/field_preview.xml", "static/src/xml/tree_view.xml"],
    "images": ["static/description/banner.png"],
    "application": False,
    "installable": True,
    "auto_install": False,
    "license": "LGPL-3",
}  # type: ignore
