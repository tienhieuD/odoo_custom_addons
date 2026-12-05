// Copyright 2026 Duotek. Licensed under the GNU Lesser General Public License v3.0 (LGPL-3).
// Odoo 15: the Settings form is a legacy view: the tick of an engine is a legacy field widget (jQuery), the popup is
// an Owl 1 dialog (a subclass of Dialog: 15 has no Dialog component to wrap)
odoo.define("dwo_attpreview_core.engine_boolean", function (require) {
"use strict";

const { dwoHolder } = require("dwo_attpreview_core.attachment_preview");
const { onWillStart, useState } = require("dwo_attpreview_core.owl_compat");
const { Dialog } = require("@web/core/dialog/dialog");
const { useService } = require("@web/core/utils/hooks");
const { _t } = require("@web/core/l10n/translation");
const AbstractField = require("web.AbstractField");
const fieldRegistry = require("web.field_registry");

const ABSOLUTE_URL = /^\s*(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
const DROP_TAGS = "script, iframe, frame, frameset, object, embed, applet, link, meta, base, form, noscript, template";

/**
 * Turns the description of an engine (HTML of ``static/catalog/<module>/index.html``) into the document shown in
 * the popup. Defense in depth: the iframe is sandboxed without scripts, the document carries a policy that allows
 * nothing but the pictures of the catalog folder, and the markup is cleaned (no script, no event handler, no remote
 * picture, no link away).
 */
function dwoAttPreviewCatalogDoc(html, baseUrl, origin = window.location.origin) {
    const doc = new DOMParser().parseFromString(html || "", "text/html");
    doc.querySelectorAll(DROP_TAGS).forEach((el) => el.remove());
    doc.body.querySelectorAll("*").forEach((el) => {
        for (const attr of [...el.attributes]) {
            const name = attr.name.toLowerCase();
            if (name.startsWith("on") || name === "srcdoc" || name === "formaction") {
                el.removeAttribute(attr.name);
            } else if (["src", "srcset", "poster", "background", "data"].includes(name) && ABSOLUTE_URL.test(attr.value)) {
                if (!attr.value.trim().toLowerCase().startsWith("data:image/")) {
                    el.removeAttribute(attr.name);
                }
            } else if (name === "href") {
                el.removeAttribute(attr.name);
            }
        }
    });
    const policy =
        "default-src 'none'; img-src " + origin + baseUrl + " data:; style-src 'unsafe-inline'";
    const style =
        "body{margin:12px 16px;font:14px/1.5 system-ui,-apple-system,'Segoe UI',sans-serif;color:#212529;background:#fff}" +
        "img{max-width:100%;height:auto}h1,h2,h3,h4{line-height:1.25}";
    return (
        "<!DOCTYPE html><html><head><meta charset='utf-8'>" +
        `<meta http-equiv="Content-Security-Policy" content="${policy}">` +
        `<base href="${origin}${baseUrl}">` +
        `<style>${style}</style></head><body>${doc.body.innerHTML}</body></html>`
    );
}

class EngineStoreDialog extends Dialog {
    setup() {
        super.setup();
        this.title = this.props.info.name;
        this.state = useState({ srcdoc: "" });
        onWillStart(async () => {
            try {
                const response = await fetch(this.props.info.description_url, { credentials: "same-origin" });
                if (response.ok) {
                    this.state.srcdoc = dwoAttPreviewCatalogDoc(await response.text(), this.props.info.base_url);
                }
            } catch {
                // no description: the popup still shows the facts and the link
            }
        });
    }

    get extensions() {
        return this.props.info.extensions.map((e) => "." + e).join(", ");
    }
}
EngineStoreDialog.size = "modal-lg";
EngineStoreDialog.bodyTemplate = "dwo_attpreview_core.EngineStoreBody";
EngineStoreDialog.footerTemplate = "dwo_attpreview_core.EngineStoreFooter";

const STATE_CLASSES = { installed: "badge-success", available: "badge-info" };

/** The checkbox of an engine module: name, file types and state; ticking a module that is not in the addons shows what it is. */
const EngineBoolean = AbstractField.extend({
    description: "",
    supportedFieldTypes: ["boolean"],
    className: "o_field_boolean",
    events: Object.assign({}, AbstractField.prototype.events, { "change input": "_onChange" }),

    // Odoo 15: `extend` copies the values, a getter would be run at once: plain methods
    _module() {
        return this.name.replace(/^module_/, "");
    },

    _getInfo() {
        let all = this.recordData.dwo_attpreview_engines || {};
        if (typeof all === "string") {
            try {
                all = JSON.parse(all);
            } catch {
                all = {};
            }
        }
        return all[this._module()];
    },

    _render() {
        const info = this._getInfo();
        const ext = ((info && info.extensions) || []).map((e) => "." + e).join(" ");
        const state = info && info.state;
        this.$el.empty();
        const $root = $("<div/>", {
            class: "o_dwo_ap_engine d-flex align-items-center flex-wrap",
            "data-module": this._module(),
            "data-state": state || "",
        });
        const id = "dwo_ap_" + this._module();
        const $box = $('<div class="custom-control custom-checkbox d-inline-block"/>');
        this.$input = $("<input/>", { type: "checkbox", class: "custom-control-input", id: id });
        this.$input.prop("checked", !!this.value).prop("disabled", this.mode === "readonly");
        $box.append(this.$input);
        $box.append(
            $("<label/>", { class: "custom-control-label", for: id }).append(
                $("<span/>", { class: "o_dwo_ap_engine_name font-weight-bold", text: info ? info.name : this._module() })
            )
        );
        $root.append($box);
        $root.append($("<span/>", { class: "o_dwo_ap_engine_ext text-muted ml-2 mr-2", text: ext }));
        $root.append(
            $("<span/>", {
                class: "o_dwo_ap_engine_state badge badge-pill " + (STATE_CLASSES[state] || "badge-secondary"),
                text: ({ installed: _t("Installed"), available: _t("Available") })[state] || _t("Not installed"),
            })
        );
        this.$el.append($root);
    },

    _onChange(ev) {
        const checked = ev.currentTarget.checked;
        const info = this._getInfo();
        if (checked && info && info.state === "missing") {
            // the module is not in the addons path: Odoo cannot install it. Show what it is and where to get it;
            // the tick does not stay.
            useService("dialog").add(
                EngineStoreDialog,
                { info },
                {
                    onClose: () => {
                        this.$input.prop("checked", false);
                        this._setValue(false);
                    },
                }
            );
            return;
        }
        this._setValue(checked);
    },
});

fieldRegistry.add("dwo_attpreview_engine_boolean", EngineBoolean);

return {dwoAttPreviewCatalogDoc, EngineStoreDialog};

});
