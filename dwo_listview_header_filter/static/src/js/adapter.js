// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
// How a list reaches the search bar of its view in this version of Odoo: a filter of a column is a filter of the
// control panel model (invisible in the Filters menu), marked ``dwoHf`` so that its icon can find it again.
odoo.define("dwo_listview_header_filter.adapter", function (require) {
"use strict";

var Domain = require("web.Domain");

/** The adapter of a list renderer, or ``null`` when the list has no search bar (a list inside a form, for instance). */
return function (renderer) {
    var controller = renderer.getParent();
    var controlPanel = controller && controller._controlPanel;
    // the controller of this very list: an x2many list has a field widget as parent
    if (!controlPanel || !controlPanel.model || controller.modelName !== renderer.state.model) {
        return null;
    }
    var model = controlPanel.model;

    /** The active filters of a column. */
    function activeFilters(name) {
        return Object.keys(model.filters)
            .map(function (id) { return model.filters[id]; })
            .filter(function (filter) {
                var group = model.groups[filter.groupId];
                return filter.dwoHf && filter.dwoHf.field === name && group &&
                    group.activeFilterIds.some(function (ids) { return ids[0] === filter.id; });
            });
    }

    return {
        active: function (name) {
            var filter = activeFilters(name)[0];
            return filter ? {state: filter.dwoHf.state, description: filter.description} : null;
        },
        apply: function (name, built, state, kind) {
            var old = activeFilters(name).map(function (filter) { return filter.id; });
            // one call: the new filter replaces the old one (one search)
            controlPanel.updateFilters([{
                type: "filter",
                description: built.description,
                domain: Domain.prototype.arrayToString(built.domain),
                invisible: true,
                dwoHf: {field: name, kind: kind, state: state}
            }], old);
        },
        reset: function (name) {
            model.deactivateFilters(activeFilters(name).map(function (filter) { return filter.id; }));
            controlPanel._reportNewQueryAndRender();
        }
    };
};

});
