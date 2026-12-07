// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
//
// Header filters kept in a Favorite. When a search is saved, the state of each column filter is written in the
// context of the Favorite (ir.filters.context) under one key named after the module:
//
//     {dwo_listview_header_filter: {v: 1, domain, cols: [{field, kind, state, domain, description}], rest}}
//
// ``domain`` is the domain the Favorite was saved with (a fingerprint), ``cols`` the column filters, ``rest`` the
// domain of the other facets of the search. When the Favorite is used again the icons of its columns are lit; when
// one of them is changed, the Favorite is split back into a facet per column plus one facet for the rest (see the
// adapter of this version), so the records shown stay the same.
//
// What is read back is never trusted: a Favorite made by hand, edited later (other domain), made by another version
// of the module, or naming a field that no longer exists (a module was uninstalled) is ignored as a whole, and the
// Favorite then works as a plain one, without lit icons. Nothing here may throw. Uninstalling the module leaves the
// key in the Favorites; it is used again if the module is installed again.
odoo.define("dwo_listview_header_filter.favorite_state", function (require) {
"use strict";

var logic = require("dwo_listview_header_filter.logic");

var KEY = "dwo_listview_header_filter";
var VERSION = 1;

function isPlainObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function scalar(v) {
    return v === null || v === false || v === true || typeof v === "string" || typeof v === "number";
}

/** Two domains written the same way (spaces apart): the Favorite was not changed after it was saved. */
function sameDomain(a, b) {
    return typeof a === "string" && typeof b === "string" && a.replace(/\s+/g, "") === b.replace(/\s+/g, "");
}

/** The state of a column filter has the shape the popover reads (a value it does not expect would break it). */
function validState(kind, state) {
    if (!isPlainObject(state)) {
        return false;
    }
    var i;
    var strings = ["op", "preset", "mode", "from", "to"];
    for (i = 0; i < strings.length; i++) {
        if (strings[i] in state && state[strings[i]] !== null && typeof state[strings[i]] !== "string") {
            return false;
        }
    }
    var scalars = ["value", "value2", "notSet"];
    for (i = 0; i < scalars.length; i++) {
        if (scalars[i] in state && !scalar(state[scalars[i]])) {
            return false;
        }
    }
    if (kind === "choice") {
        if (!Array.isArray(state.values)) {
            return false;
        }
        for (i = 0; i < state.values.length; i++) {
            var v = state.values[i];
            if (!isPlainObject(v) || !scalar(v.value) || typeof v.label !== "string") {
                return false;
            }
        }
    } else if ("values" in state) {
        return false;
    }
    return true;
}

/**
 * The header filters stored in a Favorite (its ``context`` and ``domain``), or ``null`` when there are none or they
 * cannot be trusted. ``fields`` are the fields of the model.
 */
function readFavorite(context, domain, fields) {
    try {
        if (!isPlainObject(context) || !isPlainObject(fields)) {
            return null;
        }
        var data = context[KEY];
        if (!isPlainObject(data) || data.v !== VERSION || typeof data.domain !== "string" || typeof data.rest !== "string") {
            return null;
        }
        if (!Array.isArray(data.cols) || !data.cols.length || !sameDomain(domain || "[]", data.domain)) {
            return null;
        }
        var seen = {};
        for (var i = 0; i < data.cols.length; i++) {
            var col = data.cols[i];
            if (!isPlainObject(col) || typeof col.field !== "string" || typeof col.kind !== "string" ||
                    typeof col.domain !== "string" || typeof col.description !== "string" || seen[col.field]) {
                return null;
            }
            seen[col.field] = true;
            var field = fields[col.field];
            if (!isPlainObject(field) || logic.filterKind(field) !== col.kind || !validState(col.kind, col.state)) {
                return null;
            }
            if (!logic.buildFilter(col.kind, _.extend({}, field, {name: col.field}), col.state)) {
                return null;
            }
        }
        return data;
    } catch (e) {
        return null;
    }
}

/** The data to store for ``cols`` and the ``rest`` domain (already joined), or ``null`` (nothing, or unsure). */
function describe(cols, rest, savedDomain) {
    var names = cols.map(function (c) { return c.field; });
    if (!cols.length || names.some(function (n, i) { return names.indexOf(n) !== i; })) {
        return null;
    }
    return {v: VERSION, domain: savedDomain || "[]", cols: cols, rest: rest || "[]"};
}

/** Put ``data`` (or nothing) under the key in each context, removing a key copied from a Favorite in use. */
function store(contexts, data) {
    contexts.forEach(function (context) {
        if (isPlainObject(context)) {
            delete context[KEY];
            if (data) {
                context[KEY] = data;
            }
        }
    });
}

/** A copy of a Favorite context without the key (kept by the facet of the rest when the Favorite is split). */
function otherContext(context) {
    var copy = isPlainObject(context) ? _.extend({}, context) : {};
    delete copy[KEY];
    return copy;
}

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

return {
    KEY: KEY,
    readFavorite: readFavorite,
    describe: describe,
    store: store,
    otherContext: otherContext,
    clone: clone,
};

});
