// Copyright 2026 Duotek. Licensed under the GNU Lesser General Public License v3.0 (LGPL-3).
// Preview buttons on the file fields of a form or a list: binary, many2many_binary, many2one to an attachment
// and every list or kanban of attachments (one2many / many2many / the Attachments menu). Each button opens the dialog of
// the "dwo_attpreview" service; what Odoo does on these fields (download, edit, clear, delete) is unchanged.
// Odoo 15: forms, lists and kanbans are legacy views (jQuery widgets): the classes are extended with `include`.
odoo.define("dwo_attpreview_core.field_preview", function (require) {
"use strict";

const { dwoHolder } = require("dwo_attpreview_core.attachment_preview");
const basicFields = require("web.basic_fields");
const relationalFields = require("web.relational_fields");
const ListRenderer = require("web.ListRenderer");
const KanbanRecord = require("web.KanbanRecord");
const utils = require("web.utils");

const ATTACHMENT = "ir.attachment";

/** The service of the Owl environment (a legacy widget has no `useService`). */
function service() {
    return dwoHolder.service;
}

function eyeButton(extraClass) {
    return $("<button/>", {
        type: "button",
        class: "btn btn-link btn-sm o_dwo_ap_field_preview " + extraClass,
        "aria-label": "Preview",
        title: "Preview",
    }).append('<i class="fa fa-eye"/>');
}

/** A click that only previews: nothing else of the field or of the row reacts. */
function onPreview(callback) {
    return (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
        callback();
    };
}

// --- binary --------------------------------------------------------------
basicFields.FieldBinaryFile.include({
    _render() {
        const res = this._super(...arguments);
        this._dwoAddButton();
        return res;
    },
    // Odoo 15: the button of a read-only field is a sibling of the widget (a link): it can only be added once the widget is in the form
    on_attach_callback() {
        this._super(...arguments);
        this._dwoAddButton();
    },
    /** A saved file only: a file just uploaded and not saved yet is not on the server. */
    _dwoCanPreview() {
        return !!(this.res_id && this.value && utils.is_bin_size(this.value));
    },
    _dwoAddButton() {
        this.$(".o_dwo_ap_field_preview").remove();
        this.$el.nextAll(".o_dwo_ap_field_preview").remove();
        if (!this._dwoCanPreview()) {
            return;
        }
        const preview = onPreview(() => {
            if (this.model === ATTACHMENT && ["datas", "raw"].includes(this.name)) {
                // the record is the attachment: same preview as in the chatter
                return service().open(this.res_id);
            }
            const filename = this.attrs.filename;
            return service().openField({
                model: this.model,
                resId: this.res_id,
                field: this.name,
                filenameField: filename && filename in this.recordData ? filename : undefined,
            });
        });
        if (this.mode === "readonly") {
            // after the file name, inside the link (the widget is the link; the click is stopped: no download)
            this.$el.append(eyeButton("ml-2 o_dwo_ap_field_preview_text").append(" Preview").on("click", preview));
        } else {
            // before the Edit button
            const $edit = this.$(".o_select_file_button").not(".o_hidden").first();
            const $button = eyeButton("").on("click", preview);
            if ($edit.length) {
                $button.insertBefore($edit);
            } else {
                this.$el.append($button);
            }
        }
    },
});

// --- many2many_binary ----------------------------------------------------
relationalFields.FieldMany2ManyBinaryMultiFiles.include({
    _render() {
        const res = this._super(...arguments);
        this._dwoAddButtons();
        return res;
    },
    _dwoAddButtons() {
        this.$(".o_attachment").each((i, el) => {
            const $el = $(el);
            // Odoo 15: the id of the attachment is on the picture box of the card
            const id = parseInt($el.find(".o_image_box").first().data("id"), 10);
            if (!Number.isInteger(id) || id <= 0 || $el.find(".o_dwo_ap_m2mb_preview").length) {
                return;
            }
            const $link = $("<a/>", {
                href: "#",
                class: "ml-2 o_dwo_ap_m2mb_preview",
                role: "button",
                "aria-label": "Preview",
                title: "Preview",
            })
                .append('<i class="fa fa-eye"/>')
                .on("click", onPreview(() => service().open(id)));
            const $anchor = $el.find(".caption.small").first();
            ($anchor.length ? $anchor : $el).append($link);
        });
    },
});

// --- many2one to ir.attachment ---------------------------------------------
relationalFields.FieldMany2One.include({
    _render() {
        const res = this._super(...arguments);
        this._dwoAddButton();
        return res;
    },
    on_attach_callback() {
        this._super(...arguments);
        this._dwoAddButton();
    },
    _dwoAddButton() {
        this.$(".o_dwo_ap_m2o_preview").remove();
        this.$el.nextAll(".o_dwo_ap_m2o_preview").remove();
        if (this.field.relation !== ATTACHMENT || !this.value || !this.value.res_id) {
            return;
        }
        const id = this.value.res_id;
        const $button = eyeButton("o_dwo_ap_m2o_preview").on("click", onPreview(() => service().open(id)));
        if (this.mode === "readonly") {
            // the widget is the link itself: the button is inside it, its click is stopped (the link does not open)
            $button.addClass("ml-2");
            this.$el.append($button);
        } else {
            // next to the internal link (arrow) of the field
            const $external = this.$(".o_external_button").first();
            if ($external.length) {
                $button.insertBefore($external);
            } else {
                this.$el.append($button);
            }
        }
    },
});

// --- kanban of ir.attachment (the Attachments menu opens on it) -------------
KanbanRecord.include({
    _render() {
        const res = this._super(...arguments);
        // `_render` may return a promise
        Promise.resolve(res).then(() => this._dwoAddButton());
        return res;
    },
    _dwoAddButton() {
        const data = this.recordData || {};
        if (this.modelName !== ATTACHMENT || !(data.id || this.id) || data.type === "url" || !this.$el) {
            return;
        }
        if (this.$el.find(".o_dwo_ap_kanban_preview").length) {
            return;
        }
        const id = this.recordData.id;
        const $button = eyeButton("o_dwo_ap_kanban_preview").css({ position: "absolute", top: 0, right: 0 });
        $button.on("click", onPreview(() => service().open(id)));
        this.$el.append($button);
    },
});

// --- lists of ir.attachment ------------------------------------------------
ListRenderer.include({
    _dwoHasPreviewColumn() {
        // a list (or a one2many / many2many field) of attachments gets a Preview button on each row
        return this.state && this.state.model === ATTACHMENT;
    },
    _getNumberOfCols() {
        const n = this._super(...arguments);
        return this._dwoHasPreviewColumn() ? n + 1 : n;
    },
    _renderHeader() {
        const $thead = this._super(...arguments);
        if (this._dwoHasPreviewColumn()) {
            $thead.find("tr").first().append($('<th class="o_dwo_ap_list_head" style="width: 40px;"/>'));
        }
        return $thead;
    },
    _renderFooter() {
        const $tfoot = this._super(...arguments);
        if (this._dwoHasPreviewColumn()) {
            $tfoot.find("tr").first().append("<td/>");
        }
        return $tfoot;
    },
    _renderRow(record) {
        const $tr = this._super(...arguments);
        if (this._dwoHasPreviewColumn()) {
            const $cell = $('<td class="o_data_cell o_dwo_ap_list_cell"/>');
            if (record.res_id) {
                const id = record.res_id;
                $cell.append(
                    $("<button/>", {
                        type: "button",
                        class: "btn btn-link btn-sm p-0 o_dwo_ap_list_preview",
                        "aria-label": "Preview",
                        title: "Preview",
                    })
                        .append('<i class="fa fa-eye"/>')
                        .on("click", onPreview(() => service().open(id)))
                );
            }
            // before the delete cross of an x2many (the last cell), else at the end
            const $remove = $tr.children(".o_list_record_remove").last();
            if ($remove.length) {
                $cell.insertBefore($remove);
            } else {
                $tr.append($cell);
            }
        }
        return $tr;
    },
});

});
