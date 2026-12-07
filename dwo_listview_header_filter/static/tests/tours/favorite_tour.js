/** @odoo-module **/
// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
import tour from "web_tour.tour";

// Odoo 16/17 tours: a step without ``run`` clicks its trigger, values are typed with "text"; make the steps of this
// file (written for the newer tours) mean the same here
const legacy = (steps) => steps.map((step) => {
    const s = { ...step };
    if (!s.run) {
        s.run = () => {};
    } else if (typeof s.run === "string") {
        if (s.run.startsWith("edit ") || s.run.startsWith("select ")) {
            s.run = "text " + s.run.slice(s.run.indexOf(" ") + 1);
        } else if (s.run === "press Enter") {
            s.trigger = ".o_dwo_hf .o_dwo_hf_apply";
            s.run = "click";
        }
    }
    return s;
});

const th = (name) => `.o_list_renderer th[data-name='${name}']`;
const lit = (name) => `${th(name)} .o_dwo_hf_btn.o_dwo_hf_active`;
const off = (name) => `${th(name)}:not(:has(.o_dwo_hf_active))`;
const facet = (text) => `.o_searchview_facet:contains('${text}')`;
// the element of a step (``anchor`` from Odoo 17.2, ``$anchor`` before)
const el = (step) => step.anchor || step.$anchor[0];
const press = (name) => ({
    trigger: th(name),
    run() {
        el(this).querySelector(".o_dwo_hf_btn").click();
    },
});
// a text typed by a user, with quotes, a backslash and accents: it goes through Python and back
// ("is equal to": a backslash is a wildcard escape for "contains" in the database)
const ODD = `dwo-fav 'q"\\ Việt`;
const listView = {
    trigger: ".o_action_manager .o_control_panel",
    run() {
        document.querySelector(".o_switch_view.o_list:not(.active)")?.click();
    },
};
const rows = (expected) => ({
    content: `${expected} row(s)`,
    trigger: ".o_list_renderer .o_data_row:contains('dwo-fav')",
    run() {
        const n = document.querySelectorAll(".o_list_renderer .o_data_row").length;
        if (n !== expected) {
            throw new Error(`expected ${expected} rows, found ${n}`);
        }
    },
});
// --- the search menus (this block differs per Odoo version) ---
const openMenu = { trigger: ".o_favorite_menu > .dropdown-toggle", run: "click" };
const closeMenu = [openMenu, { trigger: ".o_favorite_menu:not(:has(.dropdown-menu))" }];
const favoriteItem = (name) => `.o_favorite_menu .o_menu_item:contains(${name})`;
const saveSearch = (name) => [
    openMenu,
    // a sub-menu of Odoo 16: it opens when the pointer enters it
    { trigger: ".o_favorite_menu .o_add_favorite > .dropdown-toggle", run() {
        el(this).dispatchEvent(new MouseEvent("mouseenter"));
    } },
    { trigger: ".o_favorite_menu .o_add_favorite input.o_input", run: `edit ${name}` },
    { trigger: ".o_save_favorite", run: "click" },
    ...closeMenu,
];
// --- end of the search menus ---
const useFavorite = (name) => [
    openMenu,
    { trigger: favoriteItem(name), run: "click" },
    { trigger: facet(name) },
    ...closeMenu,
];

// 1. two column filters saved as a Favorite: the icons stay lit
tour.register("dwo_listview_header_filter_favorite_save_tour", { test: true }, legacy([
        listView,
        { trigger: `${th("name")}:has(.o_dwo_hf_btn)` },
        press("name"),
        { trigger: ".o_dwo_hf select.o_dwo_hf_op", run: "select =" },
        { trigger: ".o_dwo_hf .o_dwo_hf_value", run: `edit ${ODD}` },
        { trigger: ".o_dwo_hf .o_dwo_hf_value", run: "press Enter" },
        { trigger: facet("Việt") },
        press("type"),
        { trigger: ".o_dwo_hf[data-kind=choice] .o_dwo_hf_row:contains('URL')", run: "click" },
        { trigger: ".o_dwo_hf .o_dwo_hf_apply", run: "click" },
        { trigger: facet("Type: URL") },
        rows(1),
        ...saveSearch("DwoFav1"),
        { content: "The search is now the Favorite", trigger: facet("DwoFav1") },
        { trigger: ".o_searchview:not(:has(.o_searchview_facet:contains('Type: URL')))" },
        { content: "Its column filters are still shown on the headers", trigger: lit("name") },
        { trigger: lit("type") },
        { trigger: `${th("create_date")}:not(:has(.o_dwo_hf_active))` },
        rows(1),
]));

// 2. the Favorite read back from the server: lit icons, the popover has the values, a change splits it
tour.register("dwo_listview_header_filter_favorite_use_tour", { test: true }, legacy([
        listView,
        { trigger: `${th("name")}:has(.o_dwo_hf_btn)` },
        ...useFavorite("DwoFav1"),
        { trigger: lit("name") },
        { trigger: lit("type") },
        { content: "The list is reloaded with the Favorite", trigger: ".o_list_renderer:not(:has(.o_data_row:contains('dwo-fav-b')))" },
        rows(1),
        press("name"),
        { content: "The popover opens with the saved text", trigger: ".o_dwo_hf .o_dwo_hf_value", run() {
            if (el(this).value !== ODD) {
                throw new Error("value not restored: " + el(this).value);
            }
        } },
        { trigger: ".o_dwo_hf select.o_dwo_hf_op", run: "select ilike" },
        { trigger: ".o_dwo_hf .o_dwo_hf_value", run: "edit dwo-fav" },
        { trigger: ".o_dwo_hf .o_dwo_hf_value", run: "press Enter" },
        { content: "The Favorite is split: one facet per column", trigger: facet("Name: contains dwo-fav") },
        { trigger: facet("Type: URL") },
        { trigger: ".o_searchview:not(:has(.o_searchview_facet:contains('DwoFav1')))" },
        { trigger: lit("name") },
        { trigger: lit("type") },
        { content: "The other column of the Favorite still filters", trigger: ".o_list_renderer:not(:has(.o_data_row:contains('dwo-fav-b')))" },
        { trigger: ".o_list_renderer .o_data_row:contains('dwo-fav-c')" },
        rows(2),
]));

// 3. a Favorite saved with a group-by and a plain filter: both come back when it is split
tour.register("dwo_listview_header_filter_favorite_group_tour", { test: true }, legacy([
        listView,
        { trigger: `${th("name")}:has(.o_dwo_hf_btn)` },
        ...useFavorite("DwoFavGroup"),
        { trigger: ".o_list_renderer .o_group_header" },
        { trigger: lit("type") },
        press("type"),
        { trigger: ".o_dwo_hf .o_dwo_hf_reset", run: "click" },
        { trigger: off("type") },
        { content: "The group-by is kept", trigger: ".o_list_renderer .o_group_header" },
        { content: "The rest of the Favorite (a plain filter) is a facet of its own, with its name", trigger: facet("DwoFavGroup") },
        { content: "The rest still filters", trigger: ".o_list_renderer:not(:has(.o_data_row:contains('dwo-fav-c')))" },
        { trigger: lit("name") },
]));

// 4. Favorites whose header data cannot be trusted: they work as plain Favorites, no icon, no error
const BAD = ["DwoBadText", "DwoBadField", "DwoBadDomain", "DwoBadKind", "DwoBadState", "DwoBadVersion"];
tour.register("dwo_listview_header_filter_favorite_bad_tour", { test: true }, legacy([
        listView,
        { trigger: `${th("name")}:has(.o_dwo_hf_btn)` },
        ...BAD.flatMap((name) => [
            ...useFavorite(name),
            { content: `${name}: no lit icon`, trigger: off("name") },
            { trigger: off("type") },
            { content: `${name}: the Favorite still filters`, trigger: ".o_list_renderer:not(:has(.o_data_row:contains('dwo-fav-b')))" },
            press("name"),
            { content: `${name}: the popover opens empty`, trigger: ".o_dwo_hf .o_dwo_hf_value", run() {
                if (el(this).value) {
                    throw new Error("unexpected value " + el(this).value);
                }
            } },
            { trigger: ".o_dwo_hf .o_dwo_hf_value", run: "edit dwo-fav" },
            { trigger: ".o_dwo_hf .o_dwo_hf_value", run: "press Enter" },
            { content: `${name}: the column filter is added next to the Favorite`, trigger: facet("Name: contains dwo-fav") },
            { trigger: facet(name) },
            { trigger: `${facet("Name: contains dwo-fav")} .o_facet_remove`, run: "click" },
            { trigger: `.o_searchview:not(:has(${facet("Name: contains dwo-fav")}))` },
            { trigger: `${facet(name)} .o_facet_remove`, run: "click" },
            { trigger: ".o_searchview:not(:has(.o_searchview_facet))" },
        ]),
]));
