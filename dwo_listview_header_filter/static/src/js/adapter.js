// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
// How a list reaches the search bar of its view in this version of Odoo: the search view of the action takes new
// filters (``update_filters``) and shows each one as a facet. The facet is marked ``dwoHf`` so that its icon can find
// it again: the action manager gives the search view of a controller on request. A Favorite saved with header filters
// keeps them (see favorite_state.js): its columns are lit, and changing one of them splits the Favorite back into a
// facet per column plus one for the rest.
odoo.define("dwo_listview_header_filter.adapter", function (require) {
"use strict";

var ActionManager = require("web.ActionManager");
require("web.ActWindowActionManager");
var Domain = require("web.Domain");
var FavoriteMenu = require("web.FavoriteMenu");
var pyUtils = require("web.py_utils");
var search_inputs = require("web.search_inputs");
var session = require("web.session");
var favoriteState = require("dwo_listview_header_filter.favorite_state");

function domainText(domain) {
    return domain instanceof Array ? Domain.prototype.arrayToString(domain) : String(domain || "[]");
}

/** The Favorite behind a facet of the search bar, with its header filters: ``{facet, filter, data}`` or ``null``. */
function favoriteOf(searchView, facet) {
    try {
        var menu = searchView.favorite_menu;
        if (!facet.get("is_custom_filter") || !menu) {
            return null;
        }
        var filter = _.find(_.values(menu.filters), function (f) { return f.id === facet.get("_id"); });
        if (!filter) {
            return null;
        }
        var context = typeof filter.context === "string" ? pyUtils.eval("context", filter.context) : filter.context;
        var data = favoriteState.readFavorite(context, filter.domain, searchView._dwoHfFields || {});
        return data ? {facet: facet, filter: filter, context: context, data: data} : null;
    } catch (e) {
        return null;
    }
}

function activeFavorite(searchView) {
    var models = searchView.query.models;
    for (var i = 0; i < models.length; i++) {
        var found = favoriteOf(searchView, models[i]);
        if (found) {
            return found;
        }
    }
    return null;
}

/** What a saved search must remember of the header filters, or ``null``. */
function describe(searchView, savedDomain) {
    var cols = [];
    var rest = [];
    searchView.query.models.forEach(function (facet) {
        var kept = favoriteOf(searchView, facet);
        if (facet.dwoHf) {
            cols.push({
                field: facet.dwoHf.field,
                kind: facet.dwoHf.kind,
                state: favoriteState.clone(facet.dwoHf.state),
                domain: facet.dwoHf.domain,
                description: facet.dwoHf.description,
            });
        } else if (kept) {
            cols.push.apply(cols, kept.data.cols);
            rest.push(kept.data.rest);
        } else {
            var domain = facet.get("field").get_domain(facet, true);
            if (domain && domain.length) {
                rest.push(domainText(domain));
            }
        }
    });
    return favoriteState.describe(cols, pyUtils.assembleDomains(rest, "AND"), domainText(savedDomain));
}

/** A column facet (the same as one made by the icon). */
function columnFacet(searchView, domain, description) {
    var filter = {attrs: {domain: domain, help: description}};
    var group = new search_inputs.FilterGroup([new search_inputs.Filter(filter)], searchView,
        searchView.intervalMapping, searchView.periodMapping);
    return group.make_facet([group.make_value(filter)]);
}

/**
 * The active Favorite becomes plain facets again (one per column, one for the rest with its other context keys and
 * group-bys), without searching: the change of the column that follows makes the search.
 */
function split(searchView, favorite) {
    var query = searchView.query;
    favorite.data.cols.forEach(function (col) {
        query.add([columnFacet(searchView, col.domain, col.description)], {silent: true});
        _.last(query.models).dwoHf = {field: col.field, kind: col.kind, state: favoriteState.clone(col.state),
            description: col.description, domain: col.domain};
    });
    var context = favoriteState.otherContext(favorite.context);
    var rest = favorite.data.rest;
    if (rest.replace(/\s+/g, "") !== "[]" || Object.keys(context).length) {
        query.add([{
            category: favorite.filter.name,
            icon: "fa-filter",
            field: {
                get_context: function () { return _.omit(context, "group_by"); },
                get_groupby: function () { return context.group_by ? [{group_by: context.group_by}] : []; },
                get_domain: function (facet, noEvaluation) {
                    return noEvaluation ? rest : Domain.prototype.stringToArray(rest, session.user_context);
                },
            },
            values: [{label: favorite.filter.name, value: null}],
        }], {silent: true});
    }
    query.remove(favorite.facet, {silent: true});
}

FavoriteMenu.include({
    /** A search saved as a Favorite: its context gets the header filters (always written again). */
    _createFilter: function (filter) {
        var data = null;
        try {
            data = describe(this.searchview, filter.domain);
        } catch (e) {
            data = null;
        }
        favoriteState.store([filter.context], data);
        return this._super.apply(this, arguments);
    },
});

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
    // the fields of the list: to check the columns kept in a Favorite
    searchView._dwoHfFields = renderer.state.fields;

    /** Before a column of the active Favorite is changed. */
    function splitFor(name) {
        var favorite = activeFavorite(searchView);
        if (favorite && _.findWhere(favorite.data.cols, {field: name})) {
            try {
                split(searchView, favorite);
            } catch (e) {
                // the change of the column is added on top of what is left
            }
        }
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
            if (facet) {
                return {state: facet.dwoHf.state, description: facet.dwoHf.description};
            }
            var favorite = activeFavorite(searchView);
            var col = favorite && _.findWhere(favorite.data.cols, {field: name});
            return col ? {state: favoriteState.clone(col.state), description: col.description} : null;
        },
        apply: function (name, built, state, kind) {
            splitFor(name);
            var added = updateFilters([{domain: built.domain, help: built.description}], facets(name));
            added.forEach(function (facet) {
                facet.dwoHf = {field: name, kind: kind, state: state, description: built.description,
                    domain: domainText(built.domain)};
            });
        },
        reset: function (name) {
            splitFor(name);
            updateFilters([], facets(name));
        }
    };
};

});
