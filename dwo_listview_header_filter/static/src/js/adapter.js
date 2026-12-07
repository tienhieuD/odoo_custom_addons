// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
// How a list reaches the search bar of its view in this version of Odoo: a filter of a column is a filter of the
// control panel model (invisible in the Filters menu), marked ``dwoHf`` so that its icon can find it again. A Favorite
// saved with header filters keeps them (see favorite_state.js): its columns are lit, and changing one of them splits
// the Favorite back into a filter per column plus one for the rest.
odoo.define("dwo_listview_header_filter.adapter", function (require) {
"use strict";

var Domain = require("web.Domain");
var ControlPanelModelExtension = require("web/static/src/js/control_panel/control_panel_model_extension.js");
var pyUtils = require("web.py_utils");
var favoriteState = require("dwo_listview_header_filter.favorite_state");

var proto = ControlPanelModelExtension.prototype;
var superGet = proto.get;
var superFavoriteToIrFilter = proto._favoriteToIrFilter;

/** ``model.get("dwoHf", fieldName)``: the active query items of the filter of a column. */
proto.get = function (property) {
    if (property === "dwoHf") {
        return this._dwoHfItems(arguments[1]);
    }
    if (property === "dwoHfKept") {
        return this.dwoHfKept(arguments[1]);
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

/** The active Favorite that holds header filters: ``{filter, groupId, data}`` or ``null``. */
proto._dwoHfFavorite = function () {
    try {
        for (var i = 0; i < this.state.query.length; i++) {
            var q = this.state.query[i];
            var filter = this.state.filters[q.filterId];
            if (filter && filter.type === "favorite") {
                var data = favoriteState.readFavorite(filter.context, filter.domain, this.fields);
                if (data) {
                    return {filter: filter, groupId: q.groupId, data: data};
                }
            }
        }
    } catch (e) {
        // an unexpected model: no Favorite
    }
    return null;
};

/** The filter of a column kept in the active Favorite (``{state, description}``), or ``null``. */
proto.dwoHfKept = function (fieldName) {
    var favorite = this._dwoHfFavorite();
    var col = favorite && _.findWhere(favorite.data.cols, {field: fieldName});
    return col ? {state: favoriteState.clone(col.state), description: col.description} : null;
};

/** Before a column of the active Favorite is changed: the Favorite becomes plain filters again. */
proto._dwoHfSplit = function (fieldName) {
    var self = this;
    var favorite = this._dwoHfFavorite();
    if (!favorite || !_.findWhere(favorite.data.cols, {field: fieldName})) {
        return;
    }
    try {
        this.deactivateGroup(favorite.groupId);
        favorite.data.cols.forEach(function (col) {
            self.createNewFilters([{
                description: col.description,
                domain: col.domain,
                invisible: true,
                dwoHf: {field: col.field, kind: col.kind, state: favoriteState.clone(col.state)},
            }]);
        });
        var context = favoriteState.otherContext(favorite.filter.context);
        if (favorite.data.rest.replace(/\s+/g, "") !== "[]" || Object.keys(context).length) {
            this.createNewFilters([{
                description: favorite.filter.description,
                domain: favorite.data.rest,
                context: context,
                invisible: true,
            }]);
        }
        (favorite.filter.groupBys || []).forEach(function (groupBy) {
            var field = self.fields[String(groupBy).split(":")[0]];
            if (field) {
                try {
                    self.createNewGroupBy(_.extend({}, field, {name: String(groupBy).split(":")[0]}));
                } catch (e) {
                    // a group-by that cannot be made again is left out
                }
            }
        });
    } catch (e) {
        // the change of the column is added on top of what is left
    }
};

/** Replace the filter of a column by a new one, in one dispatch (one search). */
proto.dwoHfApply = function (fieldName, preFilter) {
    this.dwoHfReset(fieldName);
    this.createNewFilters([preFilter]);
};

proto.dwoHfReset = function (fieldName) {
    var self = this;
    this._dwoHfSplit(fieldName);
    this._dwoHfItems(fieldName).forEach(function (item) {
        self.deactivateGroup(item.groupId);
    });
};

/** What a saved search must remember of the header filters, or ``null``. */
proto._dwoHfDescribe = function (savedDomain) {
    var self = this;
    var cols = [];
    var rest = [];
    this._getGroups().forEach(function (group) {
        var only = group.activities.length === 1 ? group.activities[0].filter : null;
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
};

/** A search saved as a Favorite: its context gets the header filters (always written again). */
proto._favoriteToIrFilter = function (favorite) {
    var irFilter = superFavoriteToIrFilter.apply(this, arguments);
    var data = null;
    try {
        data = this._dwoHfDescribe(irFilter.domain);
    } catch (e) {
        data = null;
    }
    favoriteState.store([favorite.context, irFilter.context], data);
    return irFilter;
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
                return searchModel.get("dwoHfKept", name) || null;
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
