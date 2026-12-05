// Copyright 2026 DuoTEK. Licensed under the GNU General Public License v3.0 (GPL-3).
odoo.define("dwo_attpreview_dwg.dwg_viewer", function (require) {
"use strict";

const { registry } = require("@web/core/registry");
const { DwoWebglViewer } = require("dwo_attpreview_webgl.webgl_viewer");

/** Viewer of the "dwg" engine: DWG drawings. */
class DwgViewer extends DwoWebglViewer {
    static config = {
        viewerUrl: "/dwo_attpreview_dwg/asset/viewer/viewer.html",
        source: "dwo_attpreview_dwg",
        fileUrl: (id) => `/dwo_attpreview_dwg/file/${id}`,
    };
}

registry.category("dwo_attpreview.viewers").add("dwg", DwgViewer);

return {DwgViewer};

});
