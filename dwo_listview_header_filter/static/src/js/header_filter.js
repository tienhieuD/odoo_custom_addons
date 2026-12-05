// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
// The filter icon of a list column header. A filter is a search item of the search bar (a facet) that the search
// adapter marks as ours: the icon is lit while such an item is in the query, so removing the facet (or "clear all") in
// the search bar puts the icon out, and the icon's own Reset removes the facet.
odoo.define("dwo_listview_header_filter.header_filter", function (require) {
"use strict";

var core = require("web.core");
var ListRenderer = require("web.ListRenderer");
var logic = require("dwo_listview_header_filter.logic");
var Popover = require("dwo_listview_header_filter.popover");
var searchAdapter = require("dwo_listview_header_filter.adapter");

var _t = core._t;

// columns that show something else than the value of their field: no filter icon
var NO_FILTER_WIDGETS = ["handle", "list_activity", "kanban_activity", "activity_exception", "badge_ribbon"];

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

ListRenderer.include({
    destroy: function () {
        this._dwoHfClose();
        this._super.apply(this, arguments);
    },

    _renderView: function () {
        // the table is built again: a popover opened on the old header goes away
        this._dwoHfClose();
        return this._super.apply(this, arguments);
    },

    /** The icon is shown on the lists that have a search bar (not on a list inside a form) and on fields that can be filtered. */
    _renderHeaderCell: function (node) {
        var $th = this._super.apply(this, arguments);
        var name = node.attrs && node.attrs.name;
        var field = name && this.state.fields[name];
        if (!field || node.tag !== "field" || NO_FILTER_WIDGETS.indexOf(node.attrs.widget) !== -1) {
            return $th;
        }
        var kind = logic.filterKind(field);
        var label = $th.text();
        var adapter = kind && label ? searchAdapter(this) : null;
        if (!adapter) {
            return $th;
        }
        var self = this;
        var active = adapter.active(name);
        var $btn = $('<button type="button" class="o_dwo_hf_btn"><i class="fa fa-filter"/></button>')
            .attr("data-dwo-hf", name)
            .attr("title", active ? active.description : _t("Filter this column"))
            .toggleClass("o_dwo_hf_active", Boolean(active))
            .on("click", function (ev) {
                ev.stopPropagation();
                ev.preventDefault();
                self._dwoHfToggle($btn, adapter, name, field, label, kind, active);
            })
            // the header cell sorts or resizes on these: the icon is not a part of it
            .on("mousedown mouseup dblclick", function (ev) {
                ev.stopPropagation();
            });
        return $th.addClass("o_dwo_hf_th").append($btn);
    },

    _dwoHfClose: function () {
        if (this._dwoHfPopover) {
            this._dwoHfPopover.close();
        }
    },

    _dwoHfToggle: function ($btn, adapter, name, field, label, kind, active) {
        var self = this;
        if (this._dwoHfPopover && this._dwoHfPopover.options.$anchor[0] === $btn[0]) {
            this._dwoHfClose();
            return;
        }
        this._dwoHfClose();
        // the facet says the name of the column, as the user reads it
        var column = _.extend({}, field, {name: name, string: label});
        $btn.attr("data-dwo-hf-open", "1");
        this._dwoHfPopover = new Popover({
            $anchor: $btn,
            field: column,
            kind: kind,
            initial: active ? active.state : null,
            search: function (relation, term, limit) {
                return new Promise(function (resolve, reject) {
                    self._rpc({
                        model: relation,
                        method: "name_search",
                        kwargs: {name: term, args: [], operator: "ilike", limit: limit},
                    }).then(resolve, reject);
                });
            },
            onApply: function (state) {
                var built = logic.buildFilter(kind, column, state);
                if (!built) {
                    return false;
                }
                adapter.apply(name, built, clone(state), kind);
                return true;
            },
            onReset: function () {
                adapter.reset(name);
            },
            onClose: function () {
                $btn.removeAttr("data-dwo-hf-open");
                self._dwoHfPopover = null;
            },
        });
    },
});

});
