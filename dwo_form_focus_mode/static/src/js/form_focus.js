// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
odoo.define("dwo_form_focus_mode.form_focus", function (require) {
"use strict";

const ControlPanel = require("web.ControlPanel");
const config = require("web.config");
const core = require("web.core");
const FormRenderer = require("web.FormRenderer");

const { Component } = owl;
const _t = core._t;

// normal: the form as Odoo shows it (default); hide: the chatter is always hidden; auto: the chatter is hidden and a bar on
// the right opens it as a drawer. The choice is for all the form views and is remembered.
const MODES = ["normal", "hide", "auto"];
const STORAGE_MODE = "dwo_form_focus_mode.mode";
const STORAGE_WIDTH = "dwo_form_focus_mode.drawer_width";
const DEFAULT_WIDTH = 530; // the width of the chatter beside the form in Odoo (px)
const MIN_WIDTH = 360;
const WIDTH_VAR = "--dwo-ffm-drawer-width";
const TOP_VAR = "--dwo-ffm-top";

const storage = {
    get(key) {
        try {
            return window.localStorage.getItem(key);
        } catch (e) {
            return null;
        }
    },
    set(key, value) {
        try {
            if (value === null) {
                window.localStorage.removeItem(key);
            } else {
                window.localStorage.setItem(key, value);
            }
        } catch (e) {
            // the layout still changes, it is just not remembered
        }
    },
};

function readMode() {
    const value = storage.get(STORAGE_MODE);
    return MODES.includes(value) ? value : "normal";
}

function readWidth() {
    const value = Number(storage.get(STORAGE_WIDTH));
    return value >= MIN_WIDTH ? value : DEFAULT_WIDTH;
}

/** Width of the drawer, between the minimum and 92 percent of the window. */
function clampWidth(width) {
    return Math.round(Math.min(Math.max(width, MIN_WIDTH), window.innerWidth * 0.92));
}

function applyWidth(width) {
    document.documentElement.style.setProperty(WIDTH_VAR, `${clampWidth(width)}px`);
}

/** The bar, the drawer and the dimmed background start under the control panel (New, breadcrumb, pager), never over it. */
function applyTop() {
    const panel = document.querySelector(".o_action_manager .o_control_panel");
    const top = panel ? Math.max(Math.round(panel.getBoundingClientRect().bottom), 0) : 106;
    document.documentElement.style.setProperty(TOP_VAR, `${top}px`);
}

/**
 * The layout is shared by all the forms: this object holds it (the form renderer applies it to its element, the
 * buttons of the control panel read it and listen to "change").
 */
const ffm = {
    mode: readMode(),
    drawer: false,
    renderer: null, // the form of the main action, when it has a chatter
    bus: new owl.core.EventBus(),

    enabled() {
        return Boolean(this.renderer) && !config.device.isMobile;
    },

    currentMode() {
        return this.enabled() ? this.mode : "normal";
    },

    titleOf(mode) {
        return {
            normal: _t("Normal: the chatter is shown beside the form, as Odoo does."),
            hide: _t("Always hide the chatter: the form uses the full width, on every form."),
            auto: _t("Auto chatter: the chatter is hidden; a bar on the right opens it as a drawer."),
        }[mode];
    },

    set(mode) {
        if (!this.enabled() || !MODES.includes(mode) || mode === this.mode) {
            return;
        }
        this.mode = mode;
        this.drawer = false;
        storage.set(STORAGE_MODE, mode === "normal" ? null : mode);
        this.refresh();
    },

    cycle() {
        this.set(MODES[(MODES.indexOf(this.mode) + 1) % MODES.length]);
    },

    toggleDrawer() {
        applyTop();
        this.drawer = !this.drawer;
        this.refresh();
    },

    /** The handle on the left edge of the drawer: drag it to change the width (remembered). */
    startResize(ev) {
        ev.preventDefault();
        let width = readWidth();
        const move = (e) => {
            width = clampWidth(window.innerWidth - e.clientX);
            applyWidth(width);
        };
        const stop = () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", stop);
            storage.set(STORAGE_WIDTH, String(width));
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", stop);
    },

    /** Put the layout on the form (classes, bar, drawer parts) and tell the buttons. */
    refresh() {
        applyTop();
        const renderer = this.renderer;
        if (renderer && renderer.$el) {
            renderer._dwoFfmDraw();
        }
        this.bus.trigger("change");
    },
};

applyWidth(readWidth());
window.addEventListener("resize", () => {
    applyTop();
    applyWidth(readWidth());
});
document.addEventListener("keydown", (ev) => {
    if (!ffm.renderer) {
        return;
    }
    if (ev.key === "Escape" && ffm.drawer) {
        ffm.drawer = false;
        ffm.refresh();
        return;
    }
    // Alt+Shift+F (Ctrl+Shift+F on a Mac)
    const mac = /Mac/i.test(navigator.platform);
    if (ev.code === "KeyF" && ev.shiftKey && (mac ? ev.ctrlKey : ev.altKey)) {
        ev.preventDefault();
        ffm.cycle();
    }
});

/**
 * Three layouts for the form views, as buttons next to the pager: normal, chatter always hidden, and auto chatter (a bar
 * on the right opens the chatter as a drawer, with a handle to change its width). The layout is a class of the form
 * (see form_focus.scss); the choice and the width of the drawer are remembered for all the forms.
 */
FormRenderer.include({
    init(parent, state, params) {
        this._super(...arguments);
        this._dwoFfmDialog = Boolean(params && params.isFromFormViewDialog);
    },

    async _renderView() {
        const result = await this._super(...arguments);
        // a form without a chatter has nothing to hide: no buttons, no bar. Not in a dialog either.
        const has = Boolean(this._hasChatter && this._hasChatter()) && !this._dwoFfmDialog;
        if (has) {
            ffm.renderer = this;
        } else if (ffm.renderer === this) {
            ffm.renderer = null;
            ffm.drawer = false;
        }
        applyTop();
        if (has || ffm.renderer === null) {
            ffm.refresh();
        }
        this._dwoFfmDraw();
        return result;
    },

    destroy() {
        if (ffm.renderer === this) {
            ffm.renderer = null;
            ffm.drawer = false;
            ffm.bus.trigger("change");
        }
        this._super(...arguments);
    },

    /** The classes of the layout and the parts of the auto chatter (bar, dimmed background, handle, close button). */
    _dwoFfmDraw() {
        const $el = this.$el;
        $el.removeClass("o_dwo_ffm o_dwo_ffm_hide o_dwo_ffm_auto o_dwo_ffm_drawer");
        $el.children(".o_dwo_ffm_edge, .o_dwo_ffm_backdrop, .o_dwo_ffm_resizer, .o_dwo_ffm_drawer_close").remove();
        if (ffm.renderer !== this) {
            return;
        }
        const mode = ffm.currentMode();
        if (mode === "normal") {
            return;
        }
        $el.addClass(`o_dwo_ffm o_dwo_ffm_${mode}`);
        if (mode !== "auto") {
            return;
        }
        const toggle = (ev) => {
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
                .on("pointerdown", (ev) => {
                    ev.stopPropagation();
                    ffm.startResize(ev.originalEvent || ev);
                }),
            $('<button type="button" class="btn btn-secondary o_dwo_ffm_drawer_close"/>')
                .attr("title", _t("Close the chatter"))
                .append('<i class="fa fa-times" role="img"/>')
                .on("click", toggle));
    },
});

/** The buttons of the control panel, after the pager of a form view. */
class DwoFfmButton extends Component {
    mounted() {
        ffm.bus.on("change", this, this.render);
        // the form can be drawn between the first rendering of the control panel and its mounting: draw again
        this.render();
    }

    willUnmount() {
        ffm.bus.off("change", this);
    }

    get ffm() {
        return ffm;
    }
}
DwoFfmButton.template = "dwo_form_focus_mode.Button";

ControlPanel.components = Object.assign({}, ControlPanel.components, { DwoFfmButton });

});
