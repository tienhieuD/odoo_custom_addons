// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
odoo.define("dwo_attpreview_cad.cad_viewer", function (require) {
"use strict";

const { registry } = require("@web/core/registry");
const { DwoWebglViewer } = require("dwo_attpreview_webgl.webgl_viewer");

/** Viewer of the "cad" engine: DXF drawings. */
class CadViewer extends DwoWebglViewer {
    static config = {
        viewerUrl: "/dwo_attpreview_cad/asset/viewer/viewer.html",
        source: "dwo_attpreview_cad",
        fileUrl: (id) => `/dwo_attpreview_cad/file/${id}`,
    };
}

registry.category("dwo_attpreview.viewers").add("cad", CadViewer);

return {CadViewer};

});
