/** @odoo-module **/
// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
// Next to listview_sticky_header_and_column (pin button in the header, frozen column): the two icons do not overlap,
// both work, and the frozen column and the sticky header stay in place when a filter is applied.
import { registry } from "@web/core/registry";

// the pin button opens a menu (Freeze left / Freeze right / Unfreeze)
async function menuAction(button, action) {
    button.click();
    let item;
    for (let i = 0; i < 50 && !item; i++) {
        item = document.querySelector(`.lshc-pin-menu [data-lshc-action="${action}"]`);
        if (!item) await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (!item) {
        throw new Error(`pin menu item ${action} not found`);
    }
    item.click();
}

const th = (name) => `.o_list_renderer th[data-name='${name}']`;

registry.category("web_tour.tours").add("dwo_listview_header_filter_sticky_tour", {
    steps: () => [
        {
            trigger: ".o_action_manager .o_control_panel",
            run() {
                document.querySelector(".o_switch_view.o_list:not(.active)")?.click();
            },
        },
        { content: "Both icons are in the header (the pin button shows on hover only)", trigger: `${th("name")}:has(.js_pin_this_column):has(.o_dwo_hf_btn)` },
        {
            content: "The pin button and the filter icon (both shown on hover) do not overlap",
            trigger: th("name"),
            run() {
                const header = this.anchor || this.$anchor[0];
                const pin = header.querySelector(".js_pin_this_column");
                const filter = header.querySelector(".o_dwo_hf_btn");
                for (const el of [pin, filter]) {
                    el.style.setProperty("display", "block", "important");
                }
                const a = filter.getBoundingClientRect();
                const b = pin.getBoundingClientRect();
                for (const el of [pin, filter]) {
                    el.style.removeProperty("display");
                }
                const overlap = a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
                if (!a.width || !b.width || overlap) {
                    throw new Error(`the filter icon and the pin button overlap or are not drawn: ${JSON.stringify([a, b])}`);
                }
            },
        },
        { content: "Freeze the first column", trigger: th("name"), async run() {
            await menuAction(this.anchor.querySelector(".js_pin_this_column"), "left");
        } },
        { content: "The pinned column is sticky", trigger: `${th("name")}`, run() {
            if (getComputedStyle(this.anchor).position !== "sticky") {
                throw new Error("the header is not sticky");
            }
        } },
        { trigger: th("type"), run() {
            document.body.dataset.dwoHfWidth = (this.anchor || this.$anchor[0]).getBoundingClientRect().width;
            (this.anchor || this.$anchor[0]).querySelector(".o_dwo_hf_btn").click();
        } },
        { trigger: ".o_dwo_hf[data-kind=choice] .o_dwo_hf_row:contains('URL')", run: "click" },
        { trigger: ".o_dwo_hf .o_dwo_hf_apply", run: "click" },
        { trigger: `.o_searchview_facet:contains('Type: URL')` },
        { content: "The pinned column is still frozen after the filter", trigger: `${th("name")}`, run() {
            if (getComputedStyle(this.anchor).position !== "sticky") {
                throw new Error("the frozen column was lost");
            }
        } },
        { content: "Drag another column while a column is filtered", trigger: th("create_uid"), run() {
            const handle = (this.anchor || this.$anchor[0]).querySelector(".o_resize");
            const box = handle.getBoundingClientRect();
            const fire = (target, name, x) => {
                const options = { bubbles: true, button: 0, clientX: x, clientY: box.top + 5 };
                target.dispatchEvent(new PointerEvent(`pointer${name}`, options));
                target.dispatchEvent(new MouseEvent(`mouse${name}`, options));
            };
            fire(handle, "down", box.left);
            fire(window, "move", box.left + 20);
            fire(window, "up", box.left + 20);
        } },
        { content: "Remove the filter", trigger: ".o_searchview_facet:contains('Type: URL') .o_facet_remove", run: "click" },
        { content: "The column that was filtered is not kept wide", trigger: `${th("type")}:not(.o_dwo_hf_filtered)`, run() {
            const before = Number(document.body.dataset.dwoHfWidth);
            const now = (this.anchor || this.$anchor[0]).getBoundingClientRect().width;
            const saved = Object.entries(localStorage).filter(([key]) => key.endsWith("__widths")).map(([, value]) => JSON.parse(value).type);
            if (now > before + 8 || saved.some((width) => width > before + 8)) {
                throw new Error(`width kept: ${before} -> ${now}, remembered ${saved}`);
            }
        } },
        { content: "Unpin, to leave the browser storage clean", trigger: th("name"), async run() {
            await menuAction(this.anchor.querySelector(".js_pin_this_column"), "left");
        } },
    ],
});
