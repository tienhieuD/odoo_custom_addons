/** @odoo-module **/
// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
import { registry } from "@web/core/registry";

registry.category("web_tour.tours").add("dwo_attpreview_design_tour", {
    steps: () => [
        { trigger: ".o_field_widget[name=datas] .o_dwo_ap_field_preview", run: "click" },
        { trigger: ".o_dwo_ap_dialog .o_dwo_webgl" },
        { trigger: ".o_dwo_webgl[data-state=ready], .o_dwo_webgl[data-state=error] .o_dwo_webgl_error", timeout: 60000 },
        { trigger: ".o_dwo_webgl[data-state=ready], .o_dwo_webgl_download" },
    ],
});
