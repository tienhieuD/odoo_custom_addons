// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
// How a list reaches the search bar of its view in this version of Odoo: a filter of a column is a filter of the
// control panel model (invisible in the Filters menu), marked ``dwoHf`` so that its icon can find it again. A Favorite
// saved with header filters keeps them (see favorite_state.js): its columns are lit, and changing one of them splits
// the Favorite back into a filter per column plus one for the rest.
odoo.define("dwo_listview_header_filter.adapter", function (require) {
"use strict";

var ControlPanelModel = require("web.ControlPanelModel");
var Domain = require("web.Domain");
var pyUtils = require("web.py_utils");
var favoriteState = require("dwo_listview_header_filter.favorite_state");

ControlPanelModel.include({
    /** The active Favorite that holds header filters: ``{filter, data}`` or ``null``. */
    _dwoHfFavorite: function () {
        try {
            for (var i = 0; i < this.query.length; i++) {
                var group = this.groups[this.query[i]];
                var ids = group ? group.activeFilterIds : [];
                for (var j = 0; j < ids.length; j++) {
                    var filter = this.filters[ids[j][0]];
                    if (filter && filter.type === "favorite") {
                        var data = favoriteState.readFavorite(filter.context, filter.domain, this.fields);
                        if (data) {
                            return {filter: filter, data: data};
                        }
                    }
                }
            }
        } catch (e) {
            // an unexpected model: no Favorite
        }
        return null;
    },

    /** Before a column of the active Favorite is changed: the Favorite becomes plain filters again. */
    _dwoHfSplit: function (fieldName) {
        var self = this;
        var favorite = this._dwoHfFavorite();
        if (!favorite || !_.findWhere(favorite.data.cols, {field: fieldName})) {
            return;
        }
        try {
            this.deactivateFilters([favorite.filter.id]);
            favorite.data.cols.forEach(function (col) {
                self.createNewFilters([{
                    type: "filter",
                    description: col.description,
                    domain: col.domain,
                    invisible: true,
                    dwoHf: {field: col.field, kind: col.kind, state: favoriteState.clone(col.state)},
                }]);
            });
            var context = favoriteState.otherContext(favorite.filter.context);
            if (favorite.data.rest.replace(/\s+/g, "") !== "[]" || Object.keys(context).length) {
                this.createNewFilters([{
                    type: "filter",
                    description: favorite.filter.description,
                    domain: favorite.data.rest,
                    context: context,
                    invisible: true,
                }]);
            }
            (favorite.filter.groupBys || []).forEach(function (groupBy) {
                var name = String(groupBy).split(":")[0];
                var field = self.fields[name];
                if (field && ["date", "datetime"].indexOf(field.type) === -1) {
                    try {
                        self.createNewGroupBy({type: "groupBy", description: field.string, fieldName: name, fieldType: field.type});
                    } catch (e) {
                        // a group-by that cannot be made again is left out
                    }
                }
            });
        } catch (e) {
            // the change of the column is added on top of what is left
        }
    },

    /** What a saved search must remember of the header filters, or ``null``. */
    _dwoHfDescribe: function (savedDomain) {
        var self = this;
        var cols = [];
        var rest = [];
        this.query.forEach(function (groupId) {
            var group = self.groups[groupId];
            var ids = group.activeFilterIds;
            var only = ids.length === 1 ? self.filters[ids[0][0]] : null;
            var kept = only && only.type === "favorite" ? favoriteState.readFavorite(only.context, only.domain, self.fields) : null;
            if (only && only.dwoHf) {
                cols.push({
                    field: only.dwoHf.field,
                    kind: only.dwoHf.kind,
                    state: favoriteState.clone(only.dwoHf.state),
                    domain: String(only.domain),
                    description: String(only.description || only.dwoHf.field),
                });
            } else if (kept) {
                cols.push.apply(cols, kept.cols);
                rest.push(kept.rest);
            } else if (["filter", "favorite", "field"].indexOf(group.type) !== -1) {
                rest.push(self._getGroupDomain(group));
            }
        });
        return favoriteState.describe(cols, pyUtils.assembleDomains(rest, "AND"), savedDomain);
    },

    /** A search saved as a Favorite (the context object is also the one of the new Favorite): add the header filters. */
    createFilter: function (irFilter) {
        var data = null;
        try {
            data = this._dwoHfDescribe(irFilter.domain);
        } catch (e) {
            data = null;
        }
        favoriteState.store([irFilter.context], data);
        return this._super.apply(this, arguments);
    },
});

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
            if (filter) {
                return {state: filter.dwoHf.state, description: filter.description};
            }
            var favorite = model._dwoHfFavorite();
            var col = favorite && _.findWhere(favorite.data.cols, {field: name});
            return col ? {state: favoriteState.clone(col.state), description: col.description} : null;
        },
        apply: function (name, built, state, kind) {
            model._dwoHfSplit(name);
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
            model._dwoHfSplit(name);
            model.deactivateFilters(activeFilters(name).map(function (filter) { return filter.id; }));
            controlPanel._reportNewQueryAndRender();
        }
    };
};

});
