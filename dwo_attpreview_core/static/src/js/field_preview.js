/** @odoo-module **/
// Copyright 2026 Duotek. Licensed under the GNU Lesser General Public License v3.0 (LGPL-3).
// Preview buttons on the file fields of a form or a list: binary, many2many_binary, many2one to an attachment
// and every list or kanban of attachments (one2many / many2many / the Attachments menu). Each button opens the dialog of
// the "dwo_attpreview" service; what Odoo does on these fields (download, edit, clear, delete) is unchanged.
import { Component, onMounted, onPatched, useRef } from "@odoo/owl";
import { patch } from "@web/core/utils/patch";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";
import { isBinarySize } from "@web/core/utils/binary";
import { BinaryField } from "@web/views/fields/binary/binary_field";
import { Many2ManyBinaryField } from "@web/views/fields/many2many_binary/many2many_binary_field";
// Odoo 18: the many2one widget is Many2OneField (19 split it into Many2One + Many2OneField)
import { Many2OneField } from "@web/views/fields/many2one/many2one_field";
import { ListRenderer } from "@web/views/list/list_renderer";
import { KanbanRecord } from "@web/views/kanban/kanban_record";
import { encodeObjectForTemplate } from "@web/views/view_compiler";

const ATTACHMENT = "ir.attachment";

// --- binary --------------------------------------------------------------
patch(BinaryField.prototype, "dwo_attpreview_core.BinaryField", {
    setup() {
        this._super(...arguments);
        this.dwoAttPreview = useService("dwo_attpreview");
    },
    /** A saved file only: a file just uploaded and not saved yet is not on the server. */
    get dwoCanPreview() {
        const { record, value } = this.props;
        // Odoo 16: the value of the field is `props.value`
        return !!(record.resId && isBinarySize(value));
    },
    onDwoPreview() {
        const { record, name, fileNameField } = this.props;
        if (record.resModel === ATTACHMENT && ["datas", "raw"].includes(name)) {
            // the record is the attachment: same preview as in the chatter
            return this.dwoAttPreview.open(record.resId);
        }
        return this.dwoAttPreview.openField({
            model: record.resModel,
            resId: record.resId,
            field: name,
            filenameField: fileNameField && fileNameField in record.fields ? fileNameField : undefined,
        });
    },
});

// --- many2many_binary ----------------------------------------------------
patch(Many2ManyBinaryField.prototype, "dwo_attpreview_core.Many2ManyBinaryField", {
    setup() {
        this._super(...arguments);
        this.dwoAttPreview = useService("dwo_attpreview");
    },
    dwoCanPreviewFile(file) {
        return Number.isInteger(file.id) && file.id > 0;
    },
    onDwoPreviewFile(file) {
        return this.dwoAttPreview.open(file.id);
    },
});

// --- many2one to ir.attachment ---------------------------------------------
// Odoo 18: the value is `[id, display_name]` (19: `{id, display_name}` in props.value)
patch(Many2OneField.prototype, "dwo_attpreview_core.Many2OneField", {
    setup() {
        this._super(...arguments);
        this.dwoAttPreview = useService("dwo_attpreview");
    },
    get dwoCanPreview() {
        return this.relation === ATTACHMENT && !!this.resId;
    },
    onDwoPreview() {
        return this.dwoAttPreview.open(this.resId);
    },
});

// --- kanban of ir.attachment (the Attachments menu opens on it) -------------
// Odoo 16: the card is drawn by the arch of the view (no template to extend): the eye is added to the DOM of the card
patch(KanbanRecord.prototype, "dwo_attpreview_core.KanbanRecord", {
    setup() {
        this._super(...arguments);
        this.dwoAttPreview = useService("dwo_attpreview");
        const root = useRef("root");
        const addEye = () => {
            const record = this.props.record;
            const el = root.el;
            if (!el || record.resModel !== ATTACHMENT || !record.resId || record.data.type === "url") {
                return;
            }
            if (el.querySelector(".o_dwo_ap_kanban_preview")) {
                return;
            }
            const button = document.createElement("button");
            button.type = "button";
            button.className = "btn btn-link btn-sm position-absolute top-0 end-0 o_dwo_ap_kanban_preview";
            button.setAttribute("aria-label", "Preview");
            button.innerHTML = '<i class="fa fa-eye"></i>';
            button.addEventListener("click", (ev) => {
                ev.stopPropagation();
                ev.preventDefault();
                this.dwoAttPreview.open(record.resId);
            });
            el.appendChild(button);
        };
        onMounted(addEye);
        onPatched(addEye);
    },
});

// --- lists of ir.attachment ------------------------------------------------
/** The cell of the column added to every list of attachments. */
export class AttPreviewListButton extends Component {
    static template = "dwo_attpreview_core.ListButton";
    static props = { record: Object, readonly: { type: Boolean, optional: true }, "*": true };

    setup() {
        this.dwoAttPreview = useService("dwo_attpreview");
    }

    get canPreview() {
        return !!this.props.record.resId;
    }

    onClick() {
        return this.dwoAttPreview.open(this.props.record.resId);
    }
}

// Odoo 16: a view widget is the component itself in the registry
registry.category("view_widgets").add("dwo_attpreview_button", AttPreviewListButton);

const LIST_COLUMN = {
    type: "widget",
    id: "column_dwo_attpreview",
    name: "dwo_attpreview_button",
    // a widget column: the renderer reads these keys (no label)
    hasLabel: false,
    label: "",
    rawAttrs: {},
    WidgetComponent: AttPreviewListButton,
    props: {
        name: "dwo_attpreview_button",
        className: "",
        node: encodeObjectForTemplate({ attrs: {} }).slice(1, -1),
    },
};

patch(ListRenderer.prototype, "dwo_attpreview_core.ListRenderer", {
    getActiveColumns(list) {
        const columns = this._super(...arguments);
        // a list (or a one2many / many2many field) of attachments gets a Preview button on each row, unless
        // its view already places the widget itself
        if (list && list.resModel === ATTACHMENT && !columns.some((c) => c.name === LIST_COLUMN.name)) {
            return [...columns, LIST_COLUMN];
        }
        return columns;
    },
});
