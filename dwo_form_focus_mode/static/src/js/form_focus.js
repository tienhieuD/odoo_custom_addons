// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
odoo.define("dwo_form_focus_mode.form_focus", function (require) {
"use strict";

var config = require("web.config");
var core = require("web.core");
var FormRenderer = require("web.FormRenderer");

var _t = core._t;

// normal: the form as Odoo shows it (default); hide: the chatter is always hidden; auto: the chatter is hidden and a bar on
// the right opens it as a drawer. The choice is for all the form views and is remembered.
var MODES = ["normal", "hide", "auto"];
var STORAGE_MODE = "dwo_form_focus_mode.mode";
var STORAGE_WIDTH = "dwo_form_focus_mode.drawer_width";
var DEFAULT_WIDTH = 530; // the width of the chatter beside the form in Odoo (px)
var MIN_WIDTH = 360;
var WIDTH_VAR = "--dwo-ffm-drawer-width";
var TOP_VAR = "--dwo-ffm-top";
// no aria-hidden on the icons: Odoo 12 and 13 hide every [aria-hidden="true"] element (display: none !important)
var SVG = 'class="o_dwo_ffm_icon" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
var ICONS = {
    normal: "<svg " + SVG + '><rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M10.5 2.5v11"/></svg>',
    hide: "<svg " + SVG + '><rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/></svg>',
    auto: "<svg " + SVG + '><path d="M3 2.5h5v11H3a1.5 1.5 0 0 1-1.5-1.5V4A1.5 1.5 0 0 1 3 2.5z" fill="currentColor" fill-opacity=".55" stroke="none"/><rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M8 2.5v11"/></svg>'
};

function storageGet(key) {
    try {
        return window.localStorage.getItem(key);
    } catch (e) {
        return null;
    }
}

function storageSet(key, value) {
    try {
        if (value === null) {
            window.localStorage.removeItem(key);
        } else {
            window.localStorage.setItem(key, value);
        }
    } catch (e) {
        // the layout still changes, it is just not remembered
    }
}

function readMode() {
    var value = storageGet(STORAGE_MODE);
    return MODES.indexOf(value) >= 0 ? value : "normal";
}

function readWidth() {
    var value = Number(storageGet(STORAGE_WIDTH));
    return value >= MIN_WIDTH ? value : DEFAULT_WIDTH;
}

/** Width of the drawer, between the minimum and 92 percent of the window. */
function clampWidth(width) {
    return Math.round(Math.min(Math.max(width, MIN_WIDTH), window.innerWidth * 0.92));
}

function applyWidth(width) {
    document.documentElement.style.setProperty(WIDTH_VAR, clampWidth(width) + "px");
}

/** The bar, the drawer and the dimmed background start under the control panel (New, breadcrumb, pager), never over it. */
function applyTop() {
    var panel = document.querySelector(".o_control_panel");
    var top = panel ? Math.max(Math.round(panel.getBoundingClientRect().bottom), 0) : 106;
    document.documentElement.style.setProperty(TOP_VAR, top + "px");
}

/**
 * The layout is shared by all the forms: this object holds it (the form renderer applies it to its element and the
 * buttons of the control panel are drawn from it).
 */
var ffm = {
    mode: readMode(),
    drawer: false,
    renderer: null, // the form of the main action, when it has a chatter

    enabled: function () {
        return Boolean(this.renderer) && !config.device.isMobile;
    },

    currentMode: function () {
        return this.enabled() ? this.mode : "normal";
    },

    titleOf: function (mode) {
        return {
            normal: _t("Normal: the chatter is shown beside the form, as Odoo does."),
            hide: _t("Always hide the chatter: the form uses the full width, on every form."),
            auto: _t("Auto chatter: the chatter is hidden; a bar on the right opens it as a drawer."),
        }[mode];
    },

    set: function (mode) {
        if (!this.enabled() || MODES.indexOf(mode) < 0 || mode === this.mode) {
            return;
        }
        this.mode = mode;
        this.drawer = false;
        storageSet(STORAGE_MODE, mode === "normal" ? null : mode);
        this.refresh();
    },

    cycle: function () {
        this.set(MODES[(MODES.indexOf(this.mode) + 1) % MODES.length]);
    },

    toggleDrawer: function () {
        this.drawer = !this.drawer;
        this.refresh();
    },

    /** The handle on the left edge of the drawer: drag it to change the width (remembered). */
    startResize: function (ev) {
        ev.preventDefault();
        var width = readWidth();
        var move = function (e) {
            width = clampWidth(window.innerWidth - e.clientX);
            applyWidth(width);
        };
        var stop = function () {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", stop);
            storageSet(STORAGE_WIDTH, String(width));
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", stop);
    },

    /** The three buttons of the control panel, right after the pager of the form view. */
    drawButtons: function () {
        var $panel = $(".o_control_panel").first();
        $panel.find(".o_dwo_ffm_switch").remove();
        if (!this.enabled()) {
            return;
        }
        var self = this;
        var current = this.currentMode();
        var $nav = $('<nav class="o_dwo_ffm_switch d-print-none btn-group"/>');
        MODES.forEach(function (mode) {
            $nav.append($('<button type="button" class="btn btn-secondary o_dwo_ffm_toggle"/>')
                .toggleClass("active", current === mode)
                .attr({"data-mode": mode, title: self.titleOf(mode), "aria-label": self.titleOf(mode)})
                .append(ICONS[mode])
                .on("click", function (ev) {
                    ev.stopPropagation();
                    self.set(mode);
                }));
        });
        $panel.find(".o_cp_pager").first().after($nav);
    },

    /** Put the layout on the form (classes, bar, drawer parts) and draw the buttons again. */
    refresh: function () {
        applyTop();
        if (this.renderer && this.renderer.$el) {
            this.renderer._dwoFfmDraw();
        }
        this.drawButtons();
    },
};

applyWidth(readWidth());
window.addEventListener("resize", function () {
    applyTop();
    applyWidth(readWidth());
});
document.addEventListener("keydown", function (ev) {
    if (!ffm.renderer) {
        return;
    }
    if (ev.key === "Escape" && ffm.drawer) {
        ffm.drawer = false;
        ffm.refresh();
        return;
    }
    // Alt+Shift+F (Ctrl+Shift+F on a Mac)
    var mac = /Mac/i.test(navigator.platform);
    if (ev.code === "KeyF" && ev.shiftKey && (mac ? ev.ctrlKey : ev.altKey)) {
        ev.preventDefault();
        ffm.cycle();
    }
});

// The control panel is built and refreshed by the action manager at its own pace (after the form, or again later): watch
// the page and keep the buttons in step with the layout (drawn when there should be, removed when there should not).
var frame = 0;
function syncButtons() {
    frame = 0;
    var $panel = $(".o_control_panel").first();
    var has = $panel.find(".o_dwo_ffm_switch").length > 0;
    var wanted = ffm.enabled() && $panel.find(".o_cp_pager").length > 0;
    if (has !== wanted) {
        ffm.drawButtons();
    }
}
$(function () {
    new MutationObserver(function () {
        if (!frame) {
            frame = window.requestAnimationFrame(syncButtons);
        }
    }).observe(document.body, {childList: true, subtree: true});
});

/**
 * Three layouts for the form views, as buttons next to the pager: normal, chatter always hidden, and auto chatter (a bar
 * on the right opens the chatter as a drawer, with a handle to change its width). The layout is a class of the form
 * (see form_focus.scss); the choice and the width of the drawer are remembered for all the forms.
 */
FormRenderer.include({
    init: function (parent, state, params) {
        this._super.apply(this, arguments);
        this._dwoFfmDialog = Boolean(params && params.isFromFormViewDialog);
    },

    _renderView: function () {
        var self = this;
        return this._super.apply(this, arguments).then(function (result) {
            // a form without a chatter has nothing to hide: no buttons, no bar. Not in a dialog either.
            var has = Boolean(self.chatter) && !self._dwoFfmDialog;
            if (has) {
                ffm.renderer = self;
            } else if (ffm.renderer === self) {
                ffm.renderer = null;
                ffm.drawer = false;
            }
            ffm.refresh();
            self._dwoFfmDraw();
            return result;
        });
    },

    /** A form shown in a dialog is not the form of the page. */
    on_attach_callback: function () {
        this._super.apply(this, arguments);
        if (ffm.renderer === this && this.$el.closest(".modal").length) {
            this._dwoFfmDialog = true;
            ffm.renderer = null;
            ffm.drawer = false;
            ffm.refresh();
        }
    },

    destroy: function () {
        if (ffm.renderer === this) {
            ffm.renderer = null;
            ffm.drawer = false;
            ffm.drawButtons();
        }
        this._super.apply(this, arguments);
    },

    /** The classes of the layout and the parts of the auto chatter (bar, dimmed background, handle, close button). */
    _dwoFfmDraw: function () {
        var $el = this.$el;
        $el.removeClass("o_dwo_ffm o_dwo_ffm_hide o_dwo_ffm_auto o_dwo_ffm_drawer");
        $el.children(".o_dwo_ffm_edge, .o_dwo_ffm_backdrop, .o_dwo_ffm_resizer, .o_dwo_ffm_drawer_close").remove();
        if (ffm.renderer !== this) {
            return;
        }
        var mode = ffm.currentMode();
        if (mode === "normal") {
            return;
        }
        $el.addClass("o_dwo_ffm o_dwo_ffm_" + mode);
        if (mode !== "auto") {
            return;
        }
        var toggle = function (ev) {
            ev.stopPropagation();
            ffm.toggleDrawer();
        };
        if (!ffm.drawer) {
            $el.append($('<button type="button" class="o_dwo_ffm_edge"/>')
                .attr("title", _t("Show the chatter"))
                .append('<i class="fa fa-chevron-left" role="img"/>', $('<span class="o_dwo_ffm_edge_label"/>').text(_t("Auto chatter")))
                .on("click", toggle));
            return;
        }
        $el.addClass("o_dwo_ffm_drawer");
        $el.append(
            $('<div class="o_dwo_ffm_backdrop"/>').on("click", toggle),
            $('<div class="o_dwo_ffm_resizer"/>').attr("title", _t("Drag to change the width"))
                .on("pointerdown", function (ev) {
                    ev.stopPropagation();
                    ffm.startResize(ev.originalEvent || ev);
                }),
            $('<button type="button" class="btn btn-secondary o_dwo_ffm_drawer_close"/>')
                .attr("title", _t("Close the chatter"))
                .append('<i class="fa fa-times" role="img"/>')
                .on("click", toggle));
    },
});

});
