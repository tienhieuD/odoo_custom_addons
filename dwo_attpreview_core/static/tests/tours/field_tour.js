// Copyright 2026 Duotek. Licensed under the GNU Lesser General Public License v3.0 (LGPL-3).
// Odoo 17: tours are added through dwoAddTour (see tour_compat.js)
odoo.define("dwo_attpreview_core.field_tour", function (require) {
"use strict";

const { dwoAddTour } = require("dwo_attpreview_core.tour_compat");

function closeDialog() {
    return [
        { content: "Close the preview", trigger: ".modal .o_dwo_ap_close", run: "click" },
        { content: "Dialog closed", trigger: "body:not(:has(.modal))" },
    ];
}

function openAndCheck(content, button, text, title) {
    return [
        { content, trigger: button, run: "click" },
        {
            content: `The preview shows ${title}`,
            trigger: `.modal .o_dwo_ap_dialog:has(.o_dwo_ap_title:contains('${title}')) pre:contains('${text}')`,
        },
        ...closeDialog(),
    ];
}

// an <img> that is loaded and has a width
$.expr.pseudos.dwoLoaded = (el) => el.tagName === "IMG" && el.complete && el.naturalWidth > 0;

dwoAddTour("dwo_attpreview_core_field_binary_tour", {
    steps: () => [
        { content: "Odoo 15: forms open in read mode: edit", trigger: ".o_form_button_edit", run: "click" },
        {
            content: "The Preview button stands right before the Edit button of the File Content field",
            trigger: ".o_field_widget[name=datas] button.o_dwo_ap_field_preview + button.o_select_file_button",
        },
        {
            content: "Watch for a click on the hidden file input",
            trigger: ".o_field_widget[name=datas] .o_select_file_button",
            run() {
                window.__dwoFileChooser = false;
                document.addEventListener(
                    "click",
                    (ev) => {
                        if (ev.target.matches && ev.target.matches("input[type=file]")) {
                            window.__dwoFileChooser = true;
                        }
                    },
                    true
                );
            },
        },
        ...openAndCheck(
            "Preview the file",
            ".o_field_widget[name=datas] .o_dwo_ap_field_preview",
            "binary tour content",
            "notes.sample"
        ),
        {
            content: "The button did not open the file chooser and the field is unchanged",
            trigger: ".o_field_widget[name=datas] input.o_input",
            run() {
                if (window.__dwoFileChooser) {
                    throw new Error("the Preview button opened the file chooser");
                }
                if (this.anchor.value !== "notes.sample") {
                    throw new Error("unexpected file name " + this.anchor.value);
                }
            },
        },
        { content: "Clear still works", trigger: ".o_field_widget[name=datas] .o_clear_file_button", run: "click" },
        {
            content: "Empty field: upload button, no Preview",
            trigger: ".o_field_widget[name=datas]:not(:has(.o_dwo_ap_field_preview)) .o_select_file_button",
        },
        { content: "Discard", trigger: ".o_form_button_cancel", run: "click" },
        // Odoo 14 asks before it discards a modified record
        {
            content: "Confirm the discard",
            trigger: ".modal .modal-footer .btn-primary",
            // Odoo 12: the click of the tour is not taken by the button of this dialog: a jQuery click is
            run() {
                this.$anchor.click();
            },
        },
        { content: "The file is back", trigger: ".o_field_widget[name=datas] .o_dwo_ap_field_preview" },
    ],
});

dwoAddTour("dwo_attpreview_core_field_partner_tour", {
    steps: () => [
        { content: "Odoo 15: forms open in read mode: edit", trigger: ".o_form_button_edit", run: "click" },
        // binary field stored as an attachment, with a file name field
        {
            content: "Preview before Edit on a binary field of the partner",
            trigger: ".o_field_widget[name=x_dwo_file] button.o_dwo_ap_field_preview + button.o_select_file_button",
        },
        ...openAndCheck(
            "Preview the binary field",
            ".o_field_widget[name=x_dwo_file] .o_dwo_ap_field_preview",
            "contract tour content",
            "contract.sample"
        ),
        // many2many_binary
        {
            content: "many2many_binary keeps its download link and delete cross",
            trigger: ".o_field_widget[name=x_dwo_file_ids] .oe_attachment:contains('report.sample'):has(a[href^='/web/content']):has(.oe_delete)",
        },
        ...openAndCheck(
            "Preview a file of the many2many_binary field",
            ".o_field_widget[name=x_dwo_file_ids] .oe_attachment:contains('report.sample') .o_dwo_ap_m2mb_preview",
            "m2m tour content",
            "report.sample"
        ),
        // list of attachments (many2many)
        {
            content: "The list of attachments keeps its remove button",
            trigger: ".o_field_widget[name=x_dwo_list_ids] .o_data_row:contains('listed.sample') .o_list_record_remove",
        },
        ...openAndCheck(
            "Preview a row of the list",
            ".o_field_widget[name=x_dwo_list_ids] .o_data_row:contains('listed.sample') .o_dwo_ap_list_preview",
            "list tour content",
            "listed.sample"
        ),
        {
            content: "A row that cannot be previewed",
            trigger: ".o_field_widget[name=x_dwo_list_ids] .o_data_row:contains('archive.xyz') .o_dwo_ap_list_preview",
            run: "click",
        },
        {
            content: "A toast with a Download button, no dialog",
            trigger: ".o_notification:contains('archive.xyz'):has(button:contains('Download'))",
            run() {
                if (document.querySelector(".modal")) {
                    throw new Error("a dialog opened");
                }
            },
        },
        // many2one to ir.attachment
        {
            content: "The many2one keeps its internal link",
            trigger: ".o_field_widget[name=x_dwo_attachment_id]:has(.o_external_button) .o_dwo_ap_m2o_preview",
        },
        ...openAndCheck(
            "Preview the many2one",
            ".o_field_widget[name=x_dwo_attachment_id] .o_dwo_ap_m2o_preview",
            "m2o tour content",
            "main.sample"
        ),
        // read-only binary: file name link + "Preview" button
        {
            content: "Read-only binary: the download link then the Preview button",
            trigger: ".o_field_widget[name=x_dwo_ro_file]:contains('archived.sample') button.o_dwo_ap_field_preview",
        },
        ...openAndCheck(
            "Preview the read-only binary",
            ".o_field_widget[name=x_dwo_ro_file] .o_dwo_ap_field_preview",
            "readonly binary content",
            "archived.sample"
        ),
        // read-only many2one: link to the record + eye
        {
            content: "Read-only many2one: the link to the attachment then the eye",
            trigger: ".o_field_widget[name=x_dwo_ro_attachment_id]:contains('old.sample') button.o_dwo_ap_m2o_preview",
        },
        ...openAndCheck(
            "Preview the read-only many2one",
            ".o_field_widget[name=x_dwo_ro_attachment_id] .o_dwo_ap_m2o_preview",
            "readonly m2o content",
            "old.sample"
        ),
        {
            content: "Still on the partner (the eye did not follow the link)",
            trigger: ".o_form_view .o_field_widget[name=name]:has(input), .o_form_view .o_field_widget[name=name]",
            run() {
                // Odoo 17: the record is in the hash of the URL (/web#id=..&model=res.partner), not in its path
                if (!/res\.partner/.test(window.location.href)) {
                    throw new Error("navigated to " + window.location.href);
                }
            },
        },
        // Odoo 15: the runner refuses a tour that ends on a form in edition mode
        { content: "Discard (nothing was changed)", trigger: ".o_form_button_cancel", run: "click" },
        { content: "Read mode again", trigger: ".o_form_view.o_form_readonly" },
    ],
});

dwoAddTour("dwo_attpreview_core_field_menu_list_tour", {
    steps: () => [
        {
            content: "The Attachments menu opens on the kanban: each card has a Preview eye",
            trigger: ".o_kanban_record:contains('menu list.sample') .o_dwo_ap_kanban_preview",
            run: "click",
        },
        {
            content: "The preview opens from the card",
            trigger: ".modal .o_dwo_ap_dialog pre:contains('menu list content')",
        },
        ...closeDialog(),
        {
            content: "Still on the kanban, no form opened",
            trigger: ".o_kanban_view .o_kanban_record:contains('menu list.sample')",
            run() {
                if (document.querySelector(".o_form_view")) {
                    throw new Error("a form view opened");
                }
            },
        },
        { content: "Switch to the list", trigger: ".o_cp_switch_list", run: "click" },
        {
            content: "The Attachments list has a Preview column",
            trigger: ".o_list_view .o_data_row:contains('menu list.sample') .o_dwo_ap_list_preview",
            run: "click",
        },
        {
            content: "The preview opens",
            trigger: ".modal .o_dwo_ap_dialog pre:contains('menu list content')",
        },
        ...closeDialog(),
        {
            content: "Still on the list, no form opened",
            trigger: ".o_list_view .o_data_row:contains('menu list.sample')",
            run() {
                if (document.querySelector(".o_form_view")) {
                    throw new Error("a form view opened");
                }
            },
        },
        {
            content: "Selecting the row still works",
            trigger: ".o_data_row:contains('menu list.sample') .o_list_record_selector input",
            run: "click",
        },
        { content: "Row selected", trigger: ".o_data_row:contains('menu list.sample') .o_list_record_selector input:checked" },
    ],
});

dwoAddTour("dwo_attpreview_core_field_table_tour", {
    steps: () => [
        {
            content: "Preview the certificate (a binary field stored in its table)",
            trigger: ".o_field_widget[name=smtp_ssl_certificate] .o_dwo_ap_field_preview",
            run: "click",
        },
        {
            content: "The image is shown",
            // Odoo 16: the trigger waits for the picture to be loaded (a jQuery pseudo-selector, see the top of the file)
            trigger: ".modal .o_dwo_ap_content img:dwoLoaded",
            run() {},
        },
        {
            content: "The wheel zooms the image, a drag moves it, a double click fits it again",
            trigger: ".modal .o_dwo_ap_content img.o_dwo_ap_zoom",
            run() {
                const img = document.querySelector(".modal .o_dwo_ap_content img.o_dwo_ap_zoom");
                const r = img.getBoundingClientRect();
                const at = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true };
                const wheel = new WheelEvent("wheel", { ...at, deltaY: -400 });
                img.dispatchEvent(wheel);
                if (!wheel.defaultPrevented || !img.classList.contains("o_dwo_ap_zoomed") || !/scale\(/.test(img.style.transform)) {
                    throw new Error(`the wheel did not zoom: ${img.style.transform}`);
                }
                const before = img.getBoundingClientRect().left;
                const ptr = { ...at, pointerId: 1, button: 0, isPrimary: true };
                img.dispatchEvent(new PointerEvent("pointerdown", ptr));
                img.dispatchEvent(new PointerEvent("pointermove", { ...ptr, clientX: at.clientX + 40 }));
                img.dispatchEvent(new PointerEvent("pointerup", { ...ptr, clientX: at.clientX + 40 }));
                const moved = img.getBoundingClientRect().left - before;
                if (Math.abs(moved - 40) > 1) {
                    throw new Error(`the drag did not move the image by 40px: ${moved}`);
                }
                img.dispatchEvent(new MouseEvent("dblclick", at));
                if (img.style.transform || img.classList.contains("o_dwo_ap_zoomed")) {
                    throw new Error(`a double click did not fit the image again: ${img.style.transform}`);
                }
            },
        },
        ...closeDialog(),
    ],
});

});
