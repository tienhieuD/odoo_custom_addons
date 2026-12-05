// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
// How a list reaches the search bar of its view in this version of Odoo: the search view of the action takes new
// filters (``update_filters``) and shows each one as a facet. The facet is marked ``dwoHf`` so that its icon can find
// it again: the action manager gives the search view of a controller on request.
odoo.define("dwo_listview_header_filter.adapter", function (require) {
"use strict";

var ActionManager = require("web.ActionManager");
require("web.ActWindowActionManager");

ActionManager.include({
    custom_events: _.extend({}, ActionManager.prototype.custom_events, {
        dwo_hf_get_search_view: "_onDwoHfGetSearchView"
    }),

    _onDwoHfGetSearchView: function (ev) {
        var controller = this.controllers[ev.data.controllerID];
        var action = controller && this.actions[controller.actionID];
        ev.stopPropagation();
        ev.data.callback(action && action.searchView || null);
    }
});

/** The adapter of a list renderer, or ``null`` when the list has no search bar (a list inside a form, for instance). */
return function (renderer) {
    var controller = renderer.getParent();
    // the controller of this very list: an x2many list has a field widget as parent
    if (!controller || !controller.controllerID || controller.modelName !== renderer.state.model) {
        return null;
    }
    var controllerID = controller.controllerID;
    var searchView = null;
    renderer.trigger_up("dwo_hf_get_search_view", {
        controllerID: controllerID,
        callback: function (found) { searchView = found; }
    });
    if (!searchView || !searchView.query) {
        return null;
    }

    /** The facets of the filter of a column. */
    function facets(name) {
        return searchView.query.models.filter(function (facet) {
            return facet.dwoHf && facet.dwoHf.field === name;
        });
    }

    function updateFilters(newFilters, filtersToRemove) {
        var added = [];
        renderer.trigger_up("update_filters", {
            controllerID: controllerID,
            newFilters: newFilters,
            filtersToRemove: filtersToRemove,
            callback: function (addedFilters) { added = addedFilters || []; }
        });
        return added;
    }

    return {
        active: function (name) {
            var facet = facets(name)[0];
            return facet ? {state: facet.dwoHf.state, description: facet.dwoHf.description} : null;
        },
        apply: function (name, built, state, kind) {
            var added = updateFilters([{domain: built.domain, help: built.description}], facets(name));
            added.forEach(function (facet) {
                facet.dwoHf = {field: name, kind: kind, state: state, description: built.description};
            });
        },
        reset: function (name) {
            updateFilters([], facets(name));
        }
    };
};

});
