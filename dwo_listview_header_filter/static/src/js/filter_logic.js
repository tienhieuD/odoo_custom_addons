// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
// The logic of the column filters, without any widget: which operators a field has, the quick date ranges (in the
// time zone of the browser, as the list shows dates) and the domain and the text of the facet that a filter makes.
odoo.define("dwo_listview_header_filter.logic", function (require) {
"use strict";

var _t = require("web.core")._t;

// The fiscal year of this module: 1 April to 31 March of the next year (not read from the company).
var FISCAL_START_MONTH = 4;
var MAX_FACET_VALUES = 3;

var KIND_OF_TYPE = {
    char: "text",
    text: "text",
    html: "text",
    integer: "number",
    float: "number",
    monetary: "number",
    boolean: "boolean",
    date: "date",
    datetime: "date",
    selection: "choice",
    many2one: "choice",
    many2many: "choice",
    one2many: "choice"
};

/** ``text``, ``number``, ``boolean``, ``date`` or ``choice``; ``null`` when the field cannot be filtered. */
function filterKind(field) {
    if (!field || field.searchable === false) {
        return null;
    }
    return KIND_OF_TYPE[field.type] || null;
}

function textOperators() {
    return [
        {id: "ilike", label: _t("contains"), needsValue: true},
        {id: "not ilike", label: _t("does not contain"), needsValue: true},
        {id: "=", label: _t("is equal to"), needsValue: true},
        {id: "!=", label: _t("is not equal to"), needsValue: true},
        {id: "set", label: _t("is set"), needsValue: false},
        {id: "not_set", label: _t("is not set"), needsValue: false}
    ];
}

function numberOperators() {
    return [
        {id: "=", label: _t("is equal to"), needsValue: true},
        {id: "!=", label: _t("is not equal to"), needsValue: true},
        {id: ">", label: _t("is greater than"), needsValue: true},
        {id: ">=", label: _t("is greater than or equal to"), needsValue: true},
        {id: "<", label: _t("is lower than"), needsValue: true},
        {id: "<=", label: _t("is lower than or equal to"), needsValue: true},
        {id: "between", label: _t("is between"), needsValue: true, range: true}
    ];
}

// --- quick date ranges (moment objects, whole days) ---------------------------------------------------------------
function fiscalYearStart(day) {
    var year = day.month() + 1 >= FISCAL_START_MONTH ? day.year() : day.year() - 1;
    return moment({year: year, month: FISCAL_START_MONTH - 1, day: 1});
}

function today(now) {
    return now.clone().startOf("day");
}

function shiftedDay(now, n) {
    return today(now).add(n, "days");
}

function unitRange(unit, momentUnit) {
    return function (now, n) {
        var start = now.clone().startOf(momentUnit).add(n || 0, unit);
        return [start, start.clone().endOf(momentUnit).startOf("day")];
    };
}

var weekRange = unitRange("weeks", "isoWeek");
var monthRange = unitRange("months", "month");
var quarterRange = unitRange("quarters", "quarter");
var yearRange = unitRange("years", "year");

function fiscalRange(now, n) {
    var start = fiscalYearStart(now).add(n || 0, "years");
    return [start, start.clone().add(1, "years").add(-1, "days")];
}

/** The quick ranges: ``[id, label, function (now) -> [first day, last day]]``. */
function datePresets() {
    return [
        ["today", _t("Today"), function (now) { return [shiftedDay(now, 0), shiftedDay(now, 0)]; }],
        ["yesterday", _t("Yesterday"), function (now) { return [shiftedDay(now, -1), shiftedDay(now, -1)]; }],
        ["tomorrow", _t("Tomorrow"), function (now) { return [shiftedDay(now, 1), shiftedDay(now, 1)]; }],
        ["last_7_days", _t("Last 7 days"), function (now) { return [shiftedDay(now, -6), shiftedDay(now, 0)]; }],
        ["last_30_days", _t("Last 30 days"), function (now) { return [shiftedDay(now, -29), shiftedDay(now, 0)]; }],
        ["next_7_days", _t("Next 7 days"), function (now) { return [shiftedDay(now, 0), shiftedDay(now, 6)]; }],
        ["next_30_days", _t("Next 30 days"), function (now) { return [shiftedDay(now, 0), shiftedDay(now, 29)]; }],
        ["this_week", _t("This week"), function (now) { return weekRange(now, 0); }],
        ["last_week", _t("Last week"), function (now) { return weekRange(now, -1); }],
        ["next_week", _t("Next week"), function (now) { return weekRange(now, 1); }],
        ["this_month", _t("This month"), function (now) { return monthRange(now, 0); }],
        ["last_month", _t("Last month"), function (now) { return monthRange(now, -1); }],
        ["next_month", _t("Next month"), function (now) { return monthRange(now, 1); }],
        ["this_quarter", _t("This quarter"), function (now) { return quarterRange(now, 0); }],
        ["last_quarter", _t("Last quarter"), function (now) { return quarterRange(now, -1); }],
        ["next_quarter", _t("Next quarter"), function (now) { return quarterRange(now, 1); }],
        ["this_year", _t("This year"), function (now) { return yearRange(now, 0); }],
        ["last_year", _t("Last year"), function (now) { return yearRange(now, -1); }],
        ["next_year", _t("Next year"), function (now) { return yearRange(now, 1); }],
        ["this_fiscal_year", _t("This fiscal year (Apr-Mar)"), function (now) { return fiscalRange(now, 0); }],
        ["last_fiscal_year", _t("Last fiscal year (Apr-Mar)"), function (now) { return fiscalRange(now, -1); }],
        ["next_fiscal_year", _t("Next fiscal year (Apr-Mar)"), function (now) { return fiscalRange(now, 1); }]
    ];
}

function findPreset(id) {
    return datePresets().filter(function (p) { return p[0] === id; })[0];
}

/**
 * ``[first day, last day]`` (moments, whole days) of a date state, or ``null`` when nothing is chosen. A state is a
 * ``preset``, a single ``day`` (``from``) or a range (``from`` and/or ``to``: an empty end is open).
 */
function dateRange(state, now) {
    now = now || moment();
    var preset;
    if (state.preset) {
        preset = findPreset(state.preset);
        return preset ? preset[2](now) : null;
    }
    function parse(iso) {
        var value = iso ? moment(iso, "YYYY-MM-DD", true) : null;
        return value && value.isValid() ? value.startOf("day") : null;
    }
    var from = parse(state.from);
    if (state.mode === "day") {
        return from ? [from, from] : null;
    }
    var to = parse(state.to);
    return from || to ? [from, to] : null;
}

function isoDay(m) {
    return m.clone().locale("en").format("YYYY-MM-DD");
}

/** A moment in UTC, as Odoo stores a datetime: "YYYY-MM-DD HH:mm:ss". */
function utcString(m) {
    return m.clone().utc().locale("en").format("YYYY-MM-DD HH:mm:ss");
}

/**
 * The domain (a list) of a date filter. A ``date`` field is compared with days; a ``datetime`` field with the moments
 * where the first day starts and the day after the last one starts, in the time zone of the browser, in UTC.
 */
function dateDomain(fieldName, fieldType, state, now) {
    if (state.notSet) {
        return [[fieldName, "=", false]];
    }
    var range = dateRange(state, now);
    if (!range) {
        return null;
    }
    var first = range[0];
    var last = range[1];
    var domain = [];
    if (fieldType === "date") {
        if (first) { domain.push([fieldName, ">=", isoDay(first)]); }
        if (last) { domain.push([fieldName, "<=", isoDay(last)]); }
    } else {
        if (first) { domain.push([fieldName, ">=", utcString(first)]); }
        if (last) { domain.push([fieldName, "<", utcString(last.clone().add(1, "days").startOf("day"))]); }
    }
    return domain;
}

/** Text of a date filter for the facet. */
function dateDescription(state, now) {
    if (state.notSet) {
        return _t("not set");
    }
    var preset;
    if (state.preset) {
        preset = findPreset(state.preset);
        return preset ? preset[1] : "";
    }
    var range = dateRange(state, now);
    if (!range) {
        return "";
    }
    function format(m) {
        return m.format("L");
    }
    var first = range[0];
    var last = range[1];
    if (first && last) {
        return first.isSame(last) ? format(first) : format(first) + " - " + format(last);
    }
    return first ? _t("from") + " " + format(first) : _t("until") + " " + format(last);
}

function isEmpty(value) {
    return value === null || value === undefined || value === "";
}

/** Domain of a text or number filter. ``state``: ``{op, value, value2}``. */
function operatorDomain(fieldName, state) {
    var op = state.op;
    if (op === "set") {
        return [[fieldName, "!=", false]];
    }
    if (op === "not_set") {
        return [[fieldName, "=", false]];
    }
    if (op === "between") {
        if (isEmpty(state.value) || isEmpty(state.value2)) {
            return null;
        }
        return [[fieldName, ">=", state.value], [fieldName, "<=", state.value2]];
    }
    if (isEmpty(state.value)) {
        return null;
    }
    return [[fieldName, op, state.value]];
}

function operatorDescription(operators, state) {
    var operator = operators.filter(function (o) { return o.id === state.op; })[0];
    if (!operator) {
        return "";
    }
    if (!operator.needsValue) {
        return operator.label;
    }
    return operator.range ? state.value + " - " + state.value2 : operator.label + " " + state.value;
}

/** Domain of a many-values filter. ``state``: ``{values: [{value, label}], notSet}``. */
function choiceDomain(fieldName, state) {
    var values = (state.values || []).map(function (v) { return v.value; });
    if (!values.length && !state.notSet) {
        return null;
    }
    if (!values.length) {
        return [[fieldName, "=", false]];
    }
    var some = [fieldName, "in", values];
    return state.notSet ? ["|", some, [fieldName, "=", false]] : [some];
}

function choiceDescription(state) {
    var names = (state.values || []).map(function (v) { return v.label; });
    if (state.notSet) {
        names.push(_t("not set"));
    }
    return names.length > MAX_FACET_VALUES
        ? names.slice(0, MAX_FACET_VALUES).join(", ") + " +" + (names.length - MAX_FACET_VALUES)
        : names.join(", ");
}

function booleanDomain(fieldName, state) {
    if (state.value === true) {
        return [[fieldName, "=", true]];
    }
    if (state.value === false) {
        return [[fieldName, "=", false]];
    }
    return null;
}

/**
 * ``{domain, description}`` of a filter state of the given kind, or ``null`` when the state selects nothing yet.
 * ``field`` is the field of the view (name, type, string).
 */
function buildFilter(kind, field, state, now) {
    now = now || moment();
    var domain = null;
    var text = "";
    switch (kind) {
        case "text":
            domain = operatorDomain(field.name, state);
            text = operatorDescription(textOperators(), state);
            break;
        case "number":
            domain = operatorDomain(field.name, state);
            text = operatorDescription(numberOperators(), state);
            break;
        case "boolean":
            domain = booleanDomain(field.name, state);
            text = state.value ? _t("yes") : _t("no");
            break;
        case "date":
            domain = dateDomain(field.name, field.type, state, now);
            text = dateDescription(state, now);
            break;
        case "choice":
            domain = choiceDomain(field.name, state);
            text = choiceDescription(state);
            break;
    }
    if (!domain) {
        return null;
    }
    return {domain: domain, description: (field.string || field.name) + ": " + text};
}

return {
    filterKind: filterKind,
    textOperators: textOperators,
    numberOperators: numberOperators,
    datePresets: datePresets,
    buildFilter: buildFilter
};

});
