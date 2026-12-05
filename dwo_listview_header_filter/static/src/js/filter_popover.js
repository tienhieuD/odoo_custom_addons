// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
// The popover of a column filter. ``kind`` decides the form: operators and a value (text, number), quick dates or a
// day or a range (date), a Yes / No choice (boolean), or checkboxes with a search box (selection, many2one,
// many2many): the ticked values stay together at the top, untick one to drop it.
odoo.define("dwo_listview_header_filter.popover", function (require) {
"use strict";

var core = require("web.core");
var logic = require("dwo_listview_header_filter.logic");

var _t = core._t;
var PAGE = 30;
var SEARCH_DELAY = 250;

function esc(text) {
    return _.escape(text === null || text === undefined ? "" : String(text));
}

/**
 * @param {Object} options
 * @param {jQuery} options.$anchor the button the popover opens from
 * @param {Object} options.field field description (name, type, string, selection, relation, required)
 * @param {string} options.kind
 * @param {Object|null} options.initial the state of the filter in use
 * @param {function} options.search function (relation, term, limit) -> Promise of [[id, name], ...]
 * @param {function} options.onApply function (state) -> false when the state selects nothing
 * @param {function} options.onReset
 * @param {function} options.onClose
 */
function DwoHeaderFilterPopover(options) {
    this.options = options;
    var kind = options.kind;
    var state = options.initial ? JSON.parse(JSON.stringify(options.initial)) : {};
    this.state = {
        op: state.op || (kind === "number" ? "=" : "ilike"),
        value: state.value !== undefined && state.value !== null ? state.value : (kind === "boolean" ? null : ""),
        value2: state.value2 !== undefined && state.value2 !== null ? state.value2 : "",
        preset: state.preset || null,
        mode: state.mode || "day",
        from: state.from || "",
        to: state.to || "",
        notSet: Boolean(state.notSet),
        selected: state.values || [],
        options: [],
        search: "",
        limit: PAGE,
        more: false,
        loading: false
    };
    this.operators = kind === "number" ? logic.numberOperators() : logic.textOperators();
    this.timer = null;
    this.closed = false;
    this._onDocMouseDown = this._onDocMouseDown.bind(this);
    this._onKeydown = this._onKeydown.bind(this);
    this._onResize = this.close.bind(this);
    this.$el = $('<div class="o_dwo_hf_popover" role="dialog"/>');
    this.render();
    this.$el.appendTo(document.body);
    this.place();
    // the click that opens the popover must not close it
    setTimeout(function () {
        if (!this.closed) {
            document.addEventListener("mousedown", this._onDocMouseDown, true);
        }
    }.bind(this));
    document.addEventListener("keydown", this._onKeydown, true);
    window.addEventListener("resize", this._onResize);
    if (kind === "choice") {
        this.load();
    }
    this.focus();
}

DwoHeaderFilterPopover.prototype = {
    // --- the state that is applied -------------------------------------------------------------------------------
    filterState: function () {
        var s = this.state;
        switch (this.options.kind) {
            case "text":
            case "number":
                return {op: s.op, value: s.value, value2: s.value2};
            case "boolean":
                return {value: s.value};
            case "date":
                return s.preset
                    ? {preset: s.preset}
                    : s.notSet
                        ? {notSet: true}
                        : {mode: s.mode, from: s.from, to: s.mode === "day" ? "" : s.to};
            case "choice":
                return {
                    values: s.selected.map(function (v) { return {value: v.value, label: v.label}; }),
                    notSet: s.notSet
                };
        }
        return {};
    },

    canApply: function () {
        return Boolean(logic.buildFilter(this.options.kind, this.options.field, this.filterState()));
    },

    apply: function () {
        if (this.canApply() && this.options.onApply(this.filterState()) !== false) {
            this.close();
        }
    },

    reset: function () {
        this.options.onReset();
        this.close();
    },

    close: function () {
        if (this.closed) {
            return;
        }
        this.closed = true;
        clearTimeout(this.timer);
        document.removeEventListener("mousedown", this._onDocMouseDown, true);
        document.removeEventListener("keydown", this._onKeydown, true);
        window.removeEventListener("resize", this._onResize);
        this.$el.remove();
        if (this.options.onClose) {
            this.options.onClose();
        }
    },

    // --- DOM -------------------------------------------------------------------------------------------------------
    /** Below the button, its right edge on the right edge of the button, kept inside the window. */
    place: function () {
        var rect = this.options.$anchor[0].getBoundingClientRect();
        var width = this.$el.outerWidth();
        var left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
        this.$el.css({top: rect.bottom + 4, left: left});
    },

    focus: function () {
        var $input = this.$el.find(".o_dwo_hf_value, .o_dwo_hf_search").first();
        if ($input.length) {
            $input.trigger("focus");
        }
    },

    get operator() {
        var id = this.state.op;
        return this.operators.filter(function (o) { return o.id === id; })[0] || this.operators[0];
    },

    freeOptions: function () {
        var self = this;
        return this.state.options.filter(function (o) { return !self.isSelected(o.value); });
    },

    isSelected: function (value) {
        return this.state.selected.some(function (v) { return v.value === value; });
    },

    /** Draw the whole popover again (the typed text of the inputs is in the state, the focus is given back). */
    render: function () {
        var focused = document.activeElement && this.$el[0].contains(document.activeElement)
            ? document.activeElement.className : null;
        var field = this.options.field;
        var kind = this.options.kind;
        var html = '<div class="o_dwo_hf" data-kind="' + kind + '">' +
            '<div class="o_dwo_hf_title">' + esc(field.string || field.name) + "</div>";
        if (kind === "text" || kind === "number") {
            html += this.htmlOperators();
        } else if (kind === "boolean") {
            html += this.htmlBoolean();
        } else if (kind === "date") {
            html += this.htmlDate();
        } else if (kind === "choice") {
            html += this.htmlChoice();
        }
        html += this.htmlFooter() + "</div>";
        this.$el.html(html);
        this.bind();
        if (focused) {
            var cls = String(focused).split(/\s+/).filter(function (c) { return /^o_dwo_hf_(value2?|search|from|to)$/.test(c); })[0];
            if (cls) {
                var $el = this.$el.find("." + cls);
                $el.trigger("focus");
                if ($el[0] && $el[0].setSelectionRange && /text|search/.test($el[0].type)) {
                    var end = $el[0].value.length;
                    $el[0].setSelectionRange(end, end);
                }
            }
        }
    },

    htmlOperators: function () {
        var s = this.state;
        var isNumber = this.options.kind === "number";
        var operator = this.operator;
        var html = '<div class="o_dwo_hf_body"><select class="form-control form-control-sm o_dwo_hf_op">';
        this.operators.forEach(function (op) {
            html += '<option value="' + esc(op.id) + '"' + (op.id === s.op ? " selected" : "") + ">" + esc(op.label) + "</option>";
        });
        html += "</select>";
        if (operator.needsValue) {
            var step = this.options.field.type === "integer" ? "1" : "any";
            if (isNumber) {
                html += '<input type="number" step="' + step + '" class="form-control form-control-sm mt-2 o_dwo_hf_value" value="' +
                    esc(s.value) + '" placeholder="' + esc(operator.range ? _t("From") : _t("Value")) + '"/>';
            } else {
                html += '<input type="text" class="form-control form-control-sm mt-2 o_dwo_hf_value" value="' + esc(s.value) +
                    '" placeholder="' + esc(_t("Value")) + '"/>';
            }
            if (operator.range) {
                html += '<input type="number" step="' + step + '" class="form-control form-control-sm mt-2 o_dwo_hf_value2" value="' +
                    esc(s.value2) + '" placeholder="' + esc(_t("To")) + '"/>';
            }
        }
        return html + "</div>";
    },

    htmlBoolean: function () {
        var v = this.state.value;
        return '<div class="o_dwo_hf_body o_dwo_hf_bool">' +
            '<button type="button" class="o_dwo_hf_choice o_dwo_hf_yes' + (v === true ? " active" : "") + '">' + esc(_t("Yes")) + "</button>" +
            '<button type="button" class="o_dwo_hf_choice o_dwo_hf_no' + (v === false ? " active" : "") + '">' + esc(_t("No")) + "</button></div>";
    },

    htmlDate: function () {
        var s = this.state;
        var html = '<div class="o_dwo_hf_presets">';
        logic.datePresets().forEach(function (preset) {
            html += '<button type="button" class="o_dwo_hf_preset' + (s.preset === preset[0] ? " active" : "") +
                '" data-preset="' + preset[0] + '">' + esc(preset[1]) + "</button>";
        });
        html += '</div><div class="o_dwo_hf_body o_dwo_hf_dates"><div class="o_dwo_hf_modes">' +
            '<button type="button" class="o_dwo_hf_choice o_dwo_hf_mode' + (s.mode === "day" ? " active" : "") + '" data-mode="day">' + esc(_t("A day")) + "</button>" +
            '<button type="button" class="o_dwo_hf_choice o_dwo_hf_mode' + (s.mode === "range" ? " active" : "") + '" data-mode="range">' + esc(_t("Between two days")) + "</button></div>" +
            '<div class="o_dwo_hf_daterow mt-2"><input type="date" class="form-control form-control-sm o_dwo_hf_from" value="' + esc(s.from) + '"/>';
        if (s.mode === "range") {
            html += '<input type="date" class="form-control form-control-sm o_dwo_hf_to" value="' + esc(s.to) + '"/>';
        }
        html += "</div>";
        if (this.canBeNotSet()) {
            html += '<label class="o_dwo_hf_row mt-2"><input type="checkbox" class="o_dwo_hf_notset_date"' + (s.notSet ? " checked" : "") +
                "/> <span>" + esc(_t("Not set")) + "</span></label>";
        }
        return html + "</div>";
    },

    canBeNotSet: function () {
        return !this.options.field.required;
    },

    htmlChoice: function () {
        var s = this.state;
        var html = '<div class="o_dwo_hf_body"><input type="search" class="form-control form-control-sm o_dwo_hf_search" value="' +
            esc(s.search) + '" placeholder="' + esc(_t("Search...")) + '"/></div><div class="o_dwo_hf_list">';
        var free = this.freeOptions();
        if (s.selected.length || s.notSet) {
            html += '<div class="o_dwo_hf_selected">';
            if (s.notSet) {
                html += '<label class="o_dwo_hf_row o_dwo_hf_picked" data-value="__not_set"><input type="checkbox" checked="checked"/> <span class="font-italic">' +
                    esc(_t("Not set")) + "</span></label>";
            }
            s.selected.forEach(function (item) {
                html += '<label class="o_dwo_hf_row o_dwo_hf_picked" data-value="' + esc(item.value) + '"><input type="checkbox" checked="checked"/> <span>' +
                    esc(item.label) + "</span></label>";
            });
            html += "</div>";
        }
        if (this.canBeNotSet() && !s.notSet) {
            html += '<label class="o_dwo_hf_row" data-value="__not_set"><input type="checkbox"/> <span class="font-italic">' + esc(_t("Not set")) + "</span></label>";
        }
        free.forEach(function (option) {
            html += '<label class="o_dwo_hf_row" data-value="' + esc(option.value) + '"><input type="checkbox"/> <span>' + esc(option.label) + "</span></label>";
        });
        if (s.loading) {
            html += '<div class="o_dwo_hf_hint">' + esc(_t("Loading...")) + "</div>";
        } else if (!free.length && !s.selected.length) {
            html += '<div class="o_dwo_hf_hint">' + esc(_t("No value found.")) + "</div>";
        }
        if (s.more) {
            html += '<button type="button" class="btn btn-link btn-sm o_dwo_hf_more">' + esc(_t("Show more")) + "</button>";
        }
        return html + "</div>";
    },

    htmlFooter: function () {
        var hasFilter = Boolean(this.options.initial);
        var html = '<div class="o_dwo_hf_footer">';
        if (this.options.kind !== "boolean") {
            html += '<button type="button" class="btn btn-primary btn-sm o_dwo_hf_apply"' + (this.canApply() ? "" : " disabled") + ">" + esc(_t("Apply")) + "</button>";
        }
        return html + '<button type="button" class="btn btn-secondary btn-sm o_dwo_hf_reset"' + (hasFilter ? "" : " disabled") + ">" + esc(_t("Reset")) + "</button></div>";
    },

    /** Refresh what depends on the typed values (the Apply button) without drawing the form again. */
    refreshApply: function () {
        this.$el.find(".o_dwo_hf_apply").prop("disabled", !this.canApply());
    },

    // --- events ----------------------------------------------------------------------------------------------------
    bind: function () {
        var self = this;
        var $el = this.$el;
        var s = this.state;
        $el.find(".o_dwo_hf_op").on("change", function () {
            s.op = this.value;
            self.render();
            self.focus();
        });
        $el.find(".o_dwo_hf_value").on("input", function () {
            s.value = self.options.kind === "number" ? (this.value === "" ? "" : Number(this.value)) : this.value;
            self.refreshApply();
        });
        $el.find(".o_dwo_hf_value2").on("input", function () {
            s.value2 = this.value === "" ? "" : Number(this.value);
            self.refreshApply();
        });
        $el.find(".o_dwo_hf_yes").on("click", function () { s.value = true; self.apply(); });
        $el.find(".o_dwo_hf_no").on("click", function () { s.value = false; self.apply(); });
        $el.find(".o_dwo_hf_preset").on("click", function () {
            s.preset = $(this).data("preset");
            s.notSet = false;
            self.apply();
        });
        $el.find(".o_dwo_hf_mode").on("click", function () {
            s.mode = $(this).data("mode");
            s.preset = null;
            s.notSet = false;
            self.render();
        });
        $el.find(".o_dwo_hf_from, .o_dwo_hf_to").on("input", function () {
            s[$(this).hasClass("o_dwo_hf_from") ? "from" : "to"] = this.value;
            s.preset = null;
            s.notSet = false;
            self.refreshApply();
        });
        $el.find(".o_dwo_hf_notset_date").on("change", function () {
            s.notSet = this.checked;
            if (s.notSet) {
                s.preset = null;
            }
            self.refreshApply();
        });
        $el.find(".o_dwo_hf_search").on("input", function () {
            s.search = this.value;
            s.limit = PAGE;
            clearTimeout(self.timer);
            self.timer = setTimeout(function () { self.load(); }, SEARCH_DELAY);
        });
        // a row of the list: tick or untick (the label would toggle its checkbox again: stop that)
        $el.find(".o_dwo_hf_row[data-value]").on("click", function (ev) {
            ev.preventDefault();
            var raw = String($(this).attr("data-value"));
            if (raw === "__not_set") {
                s.notSet = !s.notSet;
            } else if ($(this).hasClass("o_dwo_hf_picked")) {
                s.selected = s.selected.filter(function (v) { return String(v.value) !== raw; });
            } else {
                var option = s.options.filter(function (o) { return String(o.value) === raw; })[0];
                if (option) {
                    s.selected.push({value: option.value, label: option.label});
                }
            }
            self.render();
        });
        $el.find(".o_dwo_hf_more").on("click", function () {
            s.limit += PAGE;
            self.load();
        });
        $el.find(".o_dwo_hf_apply").on("click", function () { self.apply(); });
        $el.find(".o_dwo_hf_reset").on("click", function () { self.reset(); });
        // the popover is not a part of the list: clicks and keys stay in it
        $el.on("click dblclick", function (ev) { ev.stopPropagation(); });
        $el.on("keydown", function (ev) {
            if (ev.which === 13 && ev.target.tagName !== "BUTTON") {
                ev.preventDefault();
                self.apply();
            }
        });
    },

    _onDocMouseDown: function (ev) {
        if (!this.$el[0].contains(ev.target) && !this.options.$anchor[0].contains(ev.target)) {
            this.close();
        }
    },

    _onKeydown: function (ev) {
        if (ev.which === 27) {
            ev.stopPropagation();
            this.close();
        }
    },

    // --- choice ----------------------------------------------------------------------------------------------------
    load: function () {
        var self = this;
        var s = this.state;
        var field = this.options.field;
        var term = s.search.trim();
        if (field.type === "selection") {
            var needle = term.toLowerCase();
            s.options = (field.selection || [])
                .filter(function (pair) { return pair[0] !== false && (!needle || String(pair[1]).toLowerCase().indexOf(needle) !== -1); })
                .map(function (pair) { return {value: pair[0], label: pair[1]}; });
            s.more = false;
            this.render();
            return;
        }
        s.loading = true;
        this.render();
        var limit = s.limit;
        this.options.search(field.relation, term, limit + 1).then(function (rows) {
            if (self.closed) {
                return;
            }
            s.more = rows.length > limit;
            s.options = rows.slice(0, limit).map(function (row) { return {value: row[0], label: row[1]}; });
        }).catch(function () {
            s.options = [];
            s.more = false;
        }).then(function () {
            if (!self.closed) {
                s.loading = false;
                self.render();
            }
        });
    }
};

return DwoHeaderFilterPopover;

});
