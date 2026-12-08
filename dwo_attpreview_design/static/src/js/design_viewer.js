/** @odoo-module **/
// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
import { registry } from "@web/core/registry";
import { DwoWebglViewer } from "@dwo_attpreview_webgl/js/webgl_viewer";

/** Viewer of the "design" engine: Photoshop, Illustrator, SVG, Sketch, Adobe XD, Figma, ... */
export class DesignViewer extends DwoWebglViewer {
    static config = {
        viewerUrl: "/dwo_attpreview_design/asset/viewer/viewer.html",
        source: "dwo_attpreview_design",
        fileUrl: (id) => `/dwo_attpreview_design/file/${id}`,
    };
}

registry.category("dwo_attpreview.viewers").add("design", DesignViewer);
