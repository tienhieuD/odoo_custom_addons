// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
// How a list reaches the search bar of its view in this version of Odoo: a filter of a column is a filter of the
// control panel model (invisible in the Filters menu), marked ``dwoHf`` so that its icon can find it again.
odoo.define("dwo_listview_header_filter.adapter", function (require) {
"use strict";

var Domain = require("web.Domain");
var ControlPanelModelExtension = require("web/static/src/js/control_panel/control_panel_model_extension.js");

var proto = ControlPanelModelExtension.prototype;
var superGet = proto.get;

/** ``model.get("dwoHf", fieldName)``: the active query items of the filter of a column. */
proto.get = function (property) {
    if (property === "dwoHf") {
        return this._dwoHfItems(arguments[1]);
    }
    return superGet.apply(this, arguments);
};

proto._dwoHfItems = function (fieldName) {
    var filters = this.state.filters;
    return this.state.query
        .filter(function (q) {
            var filter = filters[q.filterId];
            return filter && filter.dwoHf && filter.dwoHf.field === fieldName;
        })
        .map(function (q) {
            return {groupId: q.groupId, filter: filters[q.filterId]};
        });
};

/** Replace the filter of a column by a new one, in one dispatch (one search). */
proto.dwoHfApply = function (fieldName, preFilter) {
    this.dwoHfReset(fieldName);
    this.createNewFilters([preFilter]);
};

proto.dwoHfReset = function (fieldName) {
    var self = this;
    this._dwoHfItems(fieldName).forEach(function (item) {
        self.deactivateGroup(item.groupId);
    });
};

/** The adapter of a list renderer, or ``null`` when the list has no search bar (a list inside a form, for instance). */
return function (renderer) {
    var controller = renderer.getParent();
    var searchModel = controller && controller.searchModel;
    // the controller of this very list: an x2many list has a field widget as parent
    if (!searchModel || controller.modelName !== renderer.state.model) {
        return null;
    }
    return {
        active: function (name) {
            var items = searchModel.get("dwoHf", name);
            if (!items || !items.length) {
                return null;
            }
            return {state: items[0].filter.dwoHf.state, description: items[0].filter.description};
        },
        apply: function (name, built, state, kind) {
            searchModel.dispatch("dwoHfApply", name, {
                description: built.description,
                domain: Domain.prototype.arrayToString(built.domain),
                invisible: true,
                dwoHf: {field: name, kind: kind, state: state},
            });
        },
        reset: function (name) {
            searchModel.dispatch("dwoHfReset", name);
        },
    };
};

});
