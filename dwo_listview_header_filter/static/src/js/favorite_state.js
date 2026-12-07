/** @odoo-module **/
// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
//
// Header filters kept in a Favorite. When a search is saved, the state of each column filter is written in the
// context of the Favorite (ir.filters.context) under one key named after the module:
//
//     {dwo_listview_header_filter: {v: 1, domain, cols: [{field, kind, state, domain, description}], rest}}
//
// ``domain`` is the domain the Favorite was saved with (a fingerprint), ``cols`` the column filters, ``rest`` the
// domain of the other facets of the search. When the Favorite is used again the icons of its columns are lit; when
// one of them is changed, the Favorite is split back into a facet per column plus one facet for the rest, so the
// records shown stay the same. The stored domains are reused as they are (a "Today" saved yesterday keeps its dates).
//
// What is read back is never trusted: a Favorite made by hand, edited later (other domain), made by another version
// of the module, or naming a field that no longer exists (a module was uninstalled) is ignored as a whole, and the
// Favorite then works as a plain one, without lit icons. Nothing here may throw. Uninstalling the module leaves the
// key in the Favorites; it is used again if the module is installed again.
import { Domain } from "@web/core/domain";
import { SearchModel } from "@web/search/search_model";
import { patch } from "@web/core/utils/patch";
import { buildFilter, filterKind } from "./filter_logic";

export const FAVORITE_KEY = "dwo_listview_header_filter";
const VERSION = 1;

function isPlainObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** The canonical text of a domain (string, list or Domain); throws when it is not a valid domain. */
function domainText(domain) {
    return new Domain(domain).toString();
}

const SCALAR = (v) => v === null || v === false || v === true || typeof v === "string" || typeof v === "number";

/** The state of a column filter has the shape the popover reads (a value it does not expect would break it). */
function validState(kind, state) {
    if (!isPlainObject(state)) {
        return false;
    }
    for (const key of ["op", "preset", "mode", "from", "to"]) {
        if (key in state && state[key] !== null && typeof state[key] !== "string") {
            return false;
        }
    }
    for (const key of ["value", "value2", "notSet"]) {
        if (key in state && !SCALAR(state[key])) {
            return false;
        }
    }
    if (kind === "choice") {
        if (!Array.isArray(state.values)) {
            return false;
        }
        for (const v of state.values) {
            if (!isPlainObject(v) || !SCALAR(v.value) || typeof v.label !== "string") {
                return false;
            }
        }
    } else if ("values" in state) {
        return false;
    }
    return true;
}

/**
 * The header filters stored in a Favorite search item, or ``null`` when there are none or they cannot be trusted.
 * ``fields`` are the fields of the model (to check that each column still exists and is still filtered the same way).
 */
export function readFavorite(item, fields) {
    try {
        if (!item || item.type !== "favorite" || !isPlainObject(item.context) || !isPlainObject(fields)) {
            return null;
        }
        const data = item.context[FAVORITE_KEY];
        if (!isPlainObject(data) || data.v !== VERSION || typeof data.domain !== "string" || typeof data.rest !== "string") {
            return null;
        }
        if (!Array.isArray(data.cols) || !data.cols.length) {
            return null;
        }
        // the Favorite was changed after it was saved (domain edited by hand): its columns may say something else
        if (domainText(item.domain || "[]") !== domainText(data.domain)) {
            return null;
        }
        domainText(data.rest);
        const seen = new Set();
        for (const col of data.cols) {
            if (!isPlainObject(col) || typeof col.field !== "string" || typeof col.kind !== "string"
                || typeof col.domain !== "string" || typeof col.description !== "string" || seen.has(col.field)) {
                return null;
            }
            seen.add(col.field);
            const field = fields[col.field];
            if (!isPlainObject(field) || filterKind(field) !== col.kind || !validState(col.kind, col.state)) {
                return null;
            }
            if (!buildFilter(col.kind, { ...field, name: col.field }, col.state)) {
                return null;
            }
            domainText(col.domain);
        }
        return data;
    } catch {
        return null;
    }
}

/** The active Favorite of the search that holds header filters: ``{item, data}`` or ``null``. */
export function activeFavorite(searchModel) {
    try {
        for (const { searchItemId } of searchModel.query) {
            const item = searchModel.searchItems[searchItemId];
            if (item && item.type === "favorite") {
                const data = readFavorite(item, searchModel.searchViewFields);
                if (data) {
                    return { item, data };
                }
            }
        }
    } catch {
        // an unexpected search model: no Favorite
    }
    return null;
}

/** What a saved search must remember of the header filters of ``searchModel``, or ``null`` (nothing, or unsure). */
function describeSearch(searchModel, savedDomain) {
    const cols = [];
    const rest = [];
    for (const group of searchModel._getGroups()) {
        const items = group.activeItems.map((active) => [active, searchModel.searchItems[active.searchItemId]]);
        const [first] = items;
        const own = items.length === 1 && first[1] && first[1].dwoHf;
        const favorite = items.length === 1 && first[1] && readFavorite(first[1], searchModel.searchViewFields);
        if (own) {
            const { field, kind, state } = own;
            cols.push({
                field, kind,
                state: JSON.parse(JSON.stringify(state)),
                domain: domainText(first[1].domain),
                description: String(first[1].description || field),
            });
        } else if (favorite) {
            // a Favorite with header filters, used again and saved under another name
            cols.push(...favorite.cols);
            rest.push(favorite.rest);
        } else {
            const domains = items.map(([active]) => searchModel._getSearchItemDomain(active)).filter(Boolean);
            if (domains.length) {
                rest.push(Domain.or(domains));
            }
        }
    }
    if (!cols.length || new Set(cols.map((c) => c.field)).size !== cols.length) {
        return null;
    }
    return { v: VERSION, domain: domainText(savedDomain || "[]"), cols, rest: domainText(Domain.and(rest)) };
}

/**
 * Turn the active Favorite back into a facet per column and a facet for the rest of its domain (with its other
 * context keys), and its group-bys. Called (notifications blocked) before a column of the Favorite is changed.
 */
export function splitFavorite(searchModel, { item, data }) {
    searchModel.deactivateGroup(item.groupId);
    for (const col of data.cols) {
        searchModel.createNewFilters([{
            description: col.description,
            tooltip: col.description,
            domain: col.domain,
            invisible: "True",
            dwoHf: { field: col.field, kind: col.kind, state: JSON.parse(JSON.stringify(col.state)) },
        }]);
    }
    const context = isPlainObject(item.context) ? { ...item.context } : {};
    delete context[FAVORITE_KEY];
    const restDomain = domainText(data.rest);
    if (restDomain !== domainText([]) || Object.keys(context).length) {
        searchModel.createNewFilters([{
            description: item.description,
            tooltip: item.description,
            domain: restDomain,
            context,
            invisible: "True",
        }]);
    }
    for (const groupBy of Array.isArray(item.groupBys) ? item.groupBys : []) {
        try {
            const [fieldName, interval] = String(groupBy).split(":");
            if (searchModel.searchViewFields[fieldName]) {
                searchModel.createNewGroupBy(fieldName, interval ? { interval } : {});
            }
        } catch {
            // a group-by that cannot be made again is left out
        }
    }
}

patch(SearchModel.prototype, "dwo_listview_header_filter.favorite", {
    _getIrFilterDescription() {
        const result = this._super(...arguments);
        let data = null;
        try {
            data = describeSearch(this, result.irFilter.domain);
        } catch {
            data = null;
        }
        // always written again: the context of a Favorite in use (with its own key) is part of the saved context
        for (const context of [result.irFilter.context, result.preFavorite.context]) {
            if (isPlainObject(context)) {
                delete context[FAVORITE_KEY];
                if (data) {
                    context[FAVORITE_KEY] = data;
                }
            }
        }
        return result;
    },
});
