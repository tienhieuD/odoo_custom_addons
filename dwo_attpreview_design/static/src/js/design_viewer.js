// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
odoo.define("dwo_attpreview_design.design_viewer", function (require) {
"use strict";

const { registry } = require("@web/core/registry");
const { DwoWebglViewer } = require("dwo_attpreview_webgl.webgl_viewer");

/** Viewer of the "design" engine: Photoshop, Illustrator, SVG, Sketch, Adobe XD, Figma, ... */
class DesignViewer extends DwoWebglViewer {
    static config = {
        viewerUrl: "/dwo_attpreview_design/asset/viewer/viewer.html",
        source: "dwo_attpreview_design",
        fileUrl: (id) => `/dwo_attpreview_design/file/${id}`,
    };
}

registry.category("dwo_attpreview.viewers").add("design", DesignViewer);

return {DesignViewer};

});
