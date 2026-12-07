// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
// Header filters kept in Favorites (see favorite_state.js): saved, used again, split when changed, ignored when the
// data cannot be trusted.
odoo.define("dwo_listview_header_filter.favorite_tour", function (require) {
"use strict";

var tour = require("web_tour.tour");

var noop = function () {};
// a text typed by a user, with quotes, a backslash and accents: it goes through Python and back
// ("is equal to": a backslash is a wildcard escape for "contains" in the database)
var ODD = "dwo-fav 'q\"\\ Việt";

function th(name) {
    return ".o_list_view thead th:has(.o_dwo_hf_btn[data-dwo-hf='" + name + "'])";
}
function lit(name) {
    return ".o_list_view thead th:has(.o_dwo_hf_btn[data-dwo-hf='" + name + "'].o_dwo_hf_active)";
}
function off(name) {
    return ".o_list_view thead th:has(.o_dwo_hf_btn[data-dwo-hf='" + name + "']:not(.o_dwo_hf_active))";
}
function facet(text) {
    return ".o_searchview_facet:contains('" + text + "')";
}
function press(name) {
    return {trigger: th(name), run: function () {
        $(".o_dwo_hf_btn[data-dwo-hf='" + name + "']").click();
    }};
}
function rows(expected) {
    return {content: expected + " row(s)", trigger: ".o_list_view .o_data_row:contains('dwo-fav')", run: function () {
        var n = $(".o_list_view .o_data_row").length;
        if (n !== expected) {
            throw new Error("expected " + expected + " rows, found " + n);
        }
    }};
}
function valueIs(expected) {
    return {trigger: ".o_dwo_hf .o_dwo_hf_value", run: function () {
        var value = $(".o_dwo_hf .o_dwo_hf_value").val();
        if (value !== expected) {
            throw new Error("value " + JSON.stringify(value) + " instead of " + JSON.stringify(expected));
        }
    }};
}

// --- the search menus (this block differs per Odoo version) ---
// Odoo 12: Bootstrap dropdowns; open or close the Favorites menu only when needed
var MENU_BOX = ".o_search_options .o_dropdown:has(.o_favorites_menu)";
var MENU = MENU_BOX + " > .o_dropdown_toggler_btn";
function setMenu(open) {
    return {trigger: MENU, run: function () {
        if ($(".o_favorites_menu").hasClass("show") !== open) {
            $(MENU).click();
        }
    }};
}
function favoriteItem(name) {
    return ".o_favorites_menu a.dropdown-item:not(.o_save_search):contains(" + name + ")";
}
function saveSearch(name) {
    return [
        setMenu(true),
        {trigger: ".o_favorites_menu .o_save_search", run: "click"},
        {trigger: ".o_favorites_menu .o_save_name input.o_input", run: "text " + name},
        {trigger: ".o_favorites_menu .o_save_name button.btn-primary", run: "click"},
    ].concat(closeMenu());
}
function closeMenu() {
    return [setMenu(false), {trigger: MENU_BOX + ":has(.o_favorites_menu:not(.show))", run: noop}];
}
// --- end of the search menus ---

function useFavorite(name) {
    return [
        setMenu(true),
        {trigger: favoriteItem(name), run: "click"},
        {trigger: facet(name), run: noop},
    ].concat(closeMenu());
}

var URL = "/web#action=base.action_attachment";

tour.register("dwo_listview_header_filter_favorite_save_tour", {test: true, url: URL}, [
    {trigger: th("name"), run: noop},
    press("name"),
    {trigger: ".o_dwo_hf select.o_dwo_hf_op", run: "text ="},
    {trigger: ".o_dwo_hf .o_dwo_hf_value", run: "text " + ODD},
    {trigger: ".o_dwo_hf .o_dwo_hf_apply", run: "click"},
    {trigger: facet("Việt"), run: noop},
    {content: "The list is reloaded", trigger: ".o_list_view:not(:has(.o_data_row:contains('dwo-fav-c')))", run: noop},
    press("type"),
    {trigger: ".o_dwo_hf[data-kind=choice] .o_dwo_hf_row:contains('URL')", run: "click"},
    {trigger: ".o_dwo_hf .o_dwo_hf_apply", run: "click"},
    {trigger: facet("Type: URL"), run: noop},
    {trigger: ".o_list_view:not(:has(.o_data_row:contains('dwo-fav-c')))", run: noop},
    rows(1),
].concat(saveSearch("DwoFav1"), [
    {content: "The search is now the Favorite", trigger: facet("DwoFav1"), run: noop},
    {trigger: ".o_searchview:not(:has(.o_searchview_facet:contains('Type: URL')))", run: noop},
    {content: "Its column filters are still shown on the headers", trigger: lit("name"), run: noop},
    {trigger: lit("type"), run: noop},
    {trigger: off("create_date"), run: noop},
    rows(1),
]));

tour.register("dwo_listview_header_filter_favorite_use_tour", {test: true, url: URL}, [
    {trigger: th("name"), run: noop},
].concat(useFavorite("DwoFav1"), [
    {trigger: lit("name"), run: noop},
    {trigger: lit("type"), run: noop},
    {trigger: ".o_list_view:not(:has(.o_data_row:contains('dwo-fav-b')))", run: noop},
    rows(1),
    press("name"),
    valueIs(ODD),
    {trigger: ".o_dwo_hf select.o_dwo_hf_op", run: "text ilike"},
    {trigger: ".o_dwo_hf .o_dwo_hf_value", run: "text dwo-fav"},
    {trigger: ".o_dwo_hf .o_dwo_hf_apply", run: "click"},
    {content: "The Favorite is split: one facet per column", trigger: facet("Name: contains dwo-fav"), run: noop},
    {trigger: facet("Type: URL"), run: noop},
    {trigger: ".o_searchview:not(:has(.o_searchview_facet:contains('DwoFav1')))", run: noop},
    {trigger: lit("name"), run: noop},
    {trigger: lit("type"), run: noop},
    {trigger: ".o_list_view .o_data_row:contains('dwo-fav-c')", run: noop},
    {content: "The other column of the Favorite still filters", trigger: ".o_list_view:not(:has(.o_data_row:contains('dwo-fav-b')))", run: noop},
    rows(2),
]));

tour.register("dwo_listview_header_filter_favorite_group_tour", {test: true, url: URL}, [
    {trigger: th("name"), run: noop},
].concat(useFavorite("DwoFavGroup"), [
    {trigger: ".o_list_view .o_group_header", run: noop},
    {trigger: lit("type"), run: noop},
    press("type"),
    {trigger: ".o_dwo_hf .o_dwo_hf_reset", run: "click"},
    {trigger: off("type"), run: noop},
    {content: "The group-by is kept", trigger: ".o_list_view .o_group_header", run: noop},
    {content: "The rest of the Favorite is a facet of its own, with its name", trigger: facet("DwoFavGroup"), run: noop},
    {trigger: lit("name"), run: noop},
]));

var BAD = ["DwoBadText", "DwoBadField", "DwoBadDomain", "DwoBadKind", "DwoBadState", "DwoBadVersion"];
var badSteps = [{trigger: th("name"), run: noop}];
BAD.forEach(function (name) {
    badSteps = badSteps.concat(useFavorite(name), [
        {content: name + ": no lit icon", trigger: off("name"), run: noop},
        {trigger: off("type"), run: noop},
        {content: name + ": the Favorite still filters", trigger: ".o_list_view:not(:has(.o_data_row:contains('dwo-fav-b')))", run: noop},
        press("name"),
        valueIs(""),
        {trigger: ".o_dwo_hf .o_dwo_hf_value", run: "text dwo-fav"},
        {trigger: ".o_dwo_hf .o_dwo_hf_apply", run: "click"},
        {content: name + ": the column filter is added next to the Favorite", trigger: facet("Name: contains dwo-fav"), run: noop},
        {trigger: facet(name), run: noop},
        {trigger: facet("Name: contains dwo-fav") + " .o_facet_remove", run: "click"},
        {trigger: ".o_searchview:not(:has(" + facet("Name: contains dwo-fav") + "))", run: noop},
        {trigger: facet(name) + " .o_facet_remove", run: "click"},
        {trigger: ".o_searchview:not(:has(.o_searchview_facet))", run: noop},
    ]);
});
tour.register("dwo_listview_header_filter_favorite_bad_tour", {test: true, url: URL}, badSteps);

});
