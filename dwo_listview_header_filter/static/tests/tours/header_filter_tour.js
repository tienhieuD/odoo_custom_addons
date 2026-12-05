// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
odoo.define("dwo_listview_header_filter.header_filter_tour", function (require) {
"use strict";

var tour = require("web_tour.tour");

var noop = function () {};
// the icon shows when the pointer is on the header (not reproduced here): click it from the code
function press(name, content) {
    var step = {
        trigger: ".o_list_view thead th:has(.o_dwo_hf_btn[data-dwo-hf='" + name + "'])",
        run: function () {
            $(".o_dwo_hf_btn[data-dwo-hf='" + name + "']").click();
        },
    };
    if (content) {
        step.content = content;
    }
    return step;
}
// the icon of a column that is not filtered is hidden (shown on hover): look at the header cell
function lit(name) {
    return ".o_list_view thead th:has(.o_dwo_hf_btn[data-dwo-hf='" + name + "'].o_dwo_hf_active)";
}
function unlit(name) {
    return ".o_list_view thead th:has(.o_dwo_hf_btn[data-dwo-hf='" + name + "']:not(.o_dwo_hf_active))";
}
function facet(text) {
    return ".o_searchview_facet:contains('" + text + "')";
}
function header(name) {
    return $(".o_list_view thead th:has(.o_dwo_hf_btn[data-dwo-hf='" + name + "'])")[0];
}
// the lit icon is part of the title: next to the text, nothing covered, with a click area larger than the button
function checkRoom(name) {
    var cell = header(name);
    var button = cell.querySelector(".o_dwo_hf_btn");
    var pin = cell.querySelector(".js_pin_this_column");
    var text = document.createRange();
    var node = Array.prototype.filter.call(cell.childNodes, function (n) {
        return n.textContent.trim() && n !== button && n !== pin;
    })[0];
    text.selectNodeContents(node);
    var t = text.getBoundingClientRect();
    var b = button.getBoundingClientRect();
    var c = cell.getBoundingClientRect();
    var meet = function (x, y) {
        return x.left < y.right - 0.5 && y.left < x.right - 0.5 && x.top < y.bottom - 0.5 && y.top < x.bottom - 0.5;
    };
    var where = JSON.stringify([t.left, t.right, b.left, b.right, c.left, c.right]);
    if (getComputedStyle(button).position === "absolute" || meet(t, b) || cell.scrollWidth > cell.clientWidth + 1) {
        throw new Error("title covered or cut " + where);
    }
    if (b.left - t.right > 8 || b.right > c.right || b.left < c.left) {
        throw new Error("the icon is not next to the title " + where);
    }
    [[b.left - 3, b.top + b.height / 2], [b.left + b.width / 2, b.top - 4], [b.left + b.width / 2, b.bottom + 3]].forEach(function (p) {
        if (!button.contains(document.elementFromPoint(p[0], p[1]))) {
            throw new Error("the click area is too small at " + p);
        }
    });
}
function rowCount(expected) {
    return {
        content: expected + " row(s) in the list",
        trigger: ".o_list_view .o_data_row",
        run: function () {
            var n = $(".o_list_view .o_data_row").length;
            if (n !== expected) {
                throw new Error("expected " + expected + " rows, found " + n);
            }
        },
    };
}

// Checkboxes (selection), a quick date, operators (text), and the two-way link with the search bar
tour.register("dwo_listview_header_filter_tour", {test: true, url: "/web#action=base.action_attachment"}, [
    {content: "A filter icon in the header of a text, a selection and a date column", trigger: ".o_list_view thead th:has(.o_dwo_hf_btn[data-dwo-hf='name'])", run: noop},
    {trigger: ".o_list_view thead th:has(.o_dwo_hf_btn[data-dwo-hf='type'])", run: function () {
        document.body.dataset.dwoHfWidth = header("type").getBoundingClientRect().width;
    }},
    press("type"),
    {content: "Checkboxes of the selection field", trigger: ".o_dwo_hf[data-kind=choice] .o_dwo_hf_row:contains('URL')", run: "click"},
    {content: "The ticked value moves to the area on top", trigger: ".o_dwo_hf .o_dwo_hf_selected .o_dwo_hf_picked:contains('URL')", run: noop},
    {trigger: ".o_dwo_hf .o_dwo_hf_apply", run: "click"},
    {content: "The condition is a facet of the search bar", trigger: facet("Type: URL"), run: noop},
    {content: "The icon is lit", trigger: lit("type"), run: noop},
    {content: "The lit icon sits next to the title", trigger: lit("type"), run: function () { checkRoom("type"); }},
    {content: "Only the URL attachment is left", trigger: ".o_list_view .o_data_row:contains('dwo-hf-link')", run: noop},
    {trigger: ".o_list_view:not(:has(.o_data_row:contains('dwo-hf-a.txt')))", run: noop},
    {content: "Removing the facet in the search bar puts the icon out", trigger: facet("Type: URL") + " .o_facet_remove", run: "click"},
    {content: "Not filtered: the column gets its width back, the icon floats again", trigger: unlit("type"), run: function () {
        var before = Number(document.body.dataset.dwoHfWidth);
        var now = header("type").getBoundingClientRect().width;
        if (Math.abs(now - before) > 8) {
            throw new Error("width not restored: " + before + " -> " + now);
        }
        if (getComputedStyle(header("type").querySelector(".o_dwo_hf_btn")).position !== "absolute") {
            throw new Error("the idle icon must stay out of the flow");
        }
    }},
    // many2one: the records of the related model, with a search box
    press("create_uid"),
    {content: "Many2one values are loaded from the related model", trigger: ".o_dwo_hf[data-kind=choice] .o_dwo_hf_row[data-value]:not([data-value=__not_set])", run: noop},
    {trigger: ".o_dwo_hf .o_dwo_hf_search", run: "text admin"},
    {content: "The search box narrows the values (the admin created the test attachments)", trigger: ".o_dwo_hf .o_dwo_hf_row[data-value]:not([data-value=__not_set]):not(.o_dwo_hf_picked):contains('Admin')", run: "click"},
    {trigger: ".o_dwo_hf .o_dwo_hf_selected .o_dwo_hf_picked", run: noop},
    {trigger: ".o_dwo_hf .o_dwo_hf_apply", run: "click"},
    {trigger: facet("Created by:"), run: noop},
    {content: "The list is loaded again with the filter: the icon is lit", trigger: lit("create_uid"), run: noop},
    press("create_uid", "Reset from the icon"),
    {trigger: ".o_dwo_hf .o_dwo_hf_reset", run: "click"},
    {trigger: unlit("create_uid"), run: noop},
    // text: operators of the Odoo filters
    press("name"),
    {
        content: "Operators of a text field",
        trigger: ".o_dwo_hf[data-kind=text] select.o_dwo_hf_op",
        run: function () {
            if (!$(".o_dwo_hf_op option[value='not ilike']").length) {
                throw new Error("no 'does not contain' operator");
            }
        },
    },
    {trigger: ".o_dwo_hf .o_dwo_hf_value", run: "text dwo-hf-a"},
    {trigger: ".o_dwo_hf .o_dwo_hf_apply", run: "click"},
    {trigger: facet("Name: contains dwo-hf-a"), run: noop},
    {content: "The list is reloaded", trigger: ".o_list_view:not(:has(.o_data_row:contains('dwo-hf-link')))", run: noop},
    rowCount(1),
    // the filter of the icon can be changed: it reopens with its values
    press("name"),
    {
        content: "Reopened with the value of the filter",
        trigger: ".o_dwo_hf .o_dwo_hf_value",
        run: function () {
            if ($(".o_dwo_hf .o_dwo_hf_value").val() !== "dwo-hf-a") {
                throw new Error("value not restored: " + $(".o_dwo_hf .o_dwo_hf_value").val());
            }
        },
    },
    {trigger: ".o_dwo_hf .o_dwo_hf_reset", run: "click"},
    {content: "Reset removes the facet", trigger: ".o_searchview:not(:has(.o_searchview_facet:contains('dwo-hf-a')))", run: noop},
    {content: "The list is back", trigger: ".o_list_view .o_data_row:contains('dwo-hf-link')", run: noop},
    // date: a quick range
    press("create_date"),
    {content: "Quick dates, with the fiscal year", trigger: ".o_dwo_hf[data-kind=date] .o_dwo_hf_preset[data-preset=this_fiscal_year]", run: noop},
    {trigger: ".o_dwo_hf .o_dwo_hf_preset[data-preset=today]", run: "click"},
    {trigger: facet("Created on: Today"), run: noop},
    {trigger: lit("create_date"), run: noop},
    {content: "Clear the whole search bar: every icon goes out", trigger: ".o_searchview .o_searchview_facet .o_facet_remove", run: "click"},
    {trigger: unlit("create_date"), run: noop},
]);

});
