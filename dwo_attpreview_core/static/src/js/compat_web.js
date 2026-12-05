// Copyright 2026 Duotek. Licensed under the GNU Lesser General Public License v3.0 (LGPL-3).
// Odoo 13 has no Owl (it comes with 14): the library is shipped with this module (static/lib/owl/owl.js, Owl 1.4, LGPL-3)
// and the environment of the components is built here. The Owl templates of the family are written in the `qweb` files of
// the modules, as in Odoo 14: the legacy engine keeps them as DOM elements, they are given to Owl when the first dialog opens.
odoo.define("dwo_attpreview_core.owl_env", function (require) {
"use strict";

const core = require("web.core");

if (!owl.Component.env || !owl.Component.env.qweb) {
    owl.Component.env = {
        qweb: new owl.QWeb({ translateFn: core._t }),
        _t: core._t,
        bus: core.bus,
    };
}

const added = {};

/** Give Owl the templates of the family that the legacy engine loaded (``dwo_attpreview_*``). */
function ensureTemplates() {
    const qweb = owl.Component.env.qweb;
    const templates = core.qweb.templates || {};
    for (const name of Object.keys(templates)) {
        if (name.indexOf("dwo_attpreview_") === 0 && !added[name]) {
            added[name] = true;
            qweb.addTemplate(name, new XMLSerializer().serializeToString(templates[name]), true);
        }
    }
}

return { ensureTemplates };

});

// Odoo 13 and 14 have no "@web/core/*" modules (they appear in 15): the few that the components of this family use are
// provided here under the same names, so the code of 15 runs unchanged. Services (dialog, notification, rpc) are
// small local versions built on the legacy parts of Odoo 14 (Owl 1 components, jQuery Bootstrap modal).

odoo.define("@web/core/registry", function () {
"use strict";

const categories = {};

class Category {
    constructor() {
        this.items = {};
    }
    add(key, value) {
        this.items[key] = value;
        return this;
    }
    get(key) {
        if (!(key in this.items)) {
            throw new Error("Cannot find key " + key);
        }
        return this.items[key];
    }
    contains(key) {
        return key in this.items;
    }
    getAll() {
        return Object.values(this.items);
    }
}

const registry = {
    category(name) {
        if (!categories[name]) {
            categories[name] = new Category();
        }
        return categories[name];
    },
};
return { registry };

});

odoo.define("@web/core/l10n/translation", function (require) {
"use strict";
const core = require("web.core");
return { _t: core._t, _lt: core._lt };
});

odoo.define("@web/core/utils/strings", function () {
"use strict";
/** printf-like: only %s and %d */
function sprintf(s, ...values) {
    let i = 0;
    return String(s).replace(/%[sd]/g, () => (i < values.length ? values[i++] : ""));
}
return { sprintf };
});

odoo.define("@web/core/browser/browser", function () {
"use strict";
const browser = {
    open: (...args) => window.open(...args),
    setTimeout: (...args) => window.setTimeout(...args),
    clearTimeout: (...args) => window.clearTimeout(...args),
};
return { browser };
});

odoo.define("@web/core/network/download", function () {
"use strict";
/** Download ``url`` (a GET): a hidden link with the ``download`` attribute. */
function download({ data, url }) {
    const query = data && Object.keys(data).length ? "?" + $.param(data) : "";
    const link = document.createElement("a");
    link.href = url + query;
    link.download = "";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    return Promise.resolve();
}
return { download };
});

odoo.define("@web/core/dialog/dialog", function (require) {
"use strict";
// A subclass of Dialog is shown with the dialog service (``dialog.add(Class, props, {onClose})``), like in Odoo 15:
// ``bodyTemplate`` / ``footerTemplate`` / ``size`` / ``renderHeader`` / ``renderFooter`` / ``contentClass`` / ``fullscreen``.
const { Component, hooks } = owl;
const { useRef } = hooks;

class Dialog extends Component {
    setup() {
        this.modalRef = useRef("modal");
        this.close = this.close.bind(this);
        this.contentClass = this.constructor.contentClass;
        this.fullscreen = this.constructor.fullscreen;
        this.renderFooter = this.constructor.renderFooter;
        this.renderHeader = this.constructor.renderHeader;
        this.size = this.constructor.size;
        this.technical = this.constructor.technical;
        this.title = this.constructor.title;
        this._onKeydown = (ev) => {
            if (ev.key === "Escape" && this.el && this.isTopDialog()) {
                this.close();
            }
        };
    }
    mounted() {
        $(this.modalRef.el).modal({ backdrop: "static", keyboard: false }).modal("show");
        document.addEventListener("keydown", this._onKeydown);
    }
    willUnmount() {
        document.removeEventListener("keydown", this._onKeydown);
        $(this.modalRef.el).modal("hide");
    }
    isTopDialog() {
        const modals = document.querySelectorAll(".o_dwo_dialog_container .modal");
        return modals.length && modals[modals.length - 1] === this.modalRef.el;
    }
    close() {
        this.props.close();
    }
}
Dialog.template = "dwo_attpreview_core.Dialog14";
Dialog.contentClass = null;
Dialog.fullscreen = false;
Dialog.renderFooter = true;
Dialog.renderHeader = true;
Dialog.size = "modal-lg";
Dialog.technical = true;
Dialog.title = "Odoo";
Dialog.bodyTemplate = owl.tags.xml`<div/>`;
Dialog.footerTemplate = "dwo_attpreview_core.DialogFooterDefault14";

return { Dialog };
});

odoo.define("@web/core/confirmation_dialog/confirmation_dialog", function (require) {
"use strict";
const { Dialog } = require("@web/core/dialog/dialog");

class ConfirmationDialog extends Dialog {
    setup() {
        super.setup();
        this.title = this.props.title;
    }
    _cancel() {
        if (this.props.cancel) {
            this.props.cancel();
        }
        this.close();
    }
    _confirm() {
        if (this.props.confirm) {
            this.props.confirm();
        }
        this.close();
    }
}
ConfirmationDialog.bodyTemplate = "dwo_attpreview_core.ConfirmationBody14";
ConfirmationDialog.footerTemplate = "dwo_attpreview_core.ConfirmationFooter14";
ConfirmationDialog.size = "modal-md";
return { ConfirmationDialog };
});

odoo.define("@web/core/utils/hooks", function (require) {
"use strict";
const ajax = require("web.ajax");
const { registry } = require("@web/core/registry");

// ---- dialog service: mounts the Owl component of a dialog in a container of the page
let dialogId = 0;
const dialogService = {
    add(DialogClass, props, options = {}) {
        require("dwo_attpreview_core.owl_env").ensureTemplates();
        let container = document.querySelector(".o_dwo_dialog_container");
        if (!container) {
            container = document.createElement("div");
            container.className = "o_dwo_dialog_container";
            document.body.appendChild(container);
        }
        const host = document.createElement("div");
        container.appendChild(host);
        const id = ++dialogId;
        let component = null;
        let closed = false;
        const close = () => {
            if (closed) {
                return;
            }
            closed = true;
            if (component) {
                component.destroy();
            }
            host.remove();
            if (!document.querySelector(".o_dwo_dialog_container .modal")) {
                $("body").removeClass("modal-open");
            }
            if (options.onClose) {
                options.onClose();
            }
        };
        component = new DialogClass(null, Object.assign({}, props, { close }));
        component.mount(host);
        return close;
    },
};

// ---- notification service: a small toast (Odoo 14 has no Owl notification component)
const notificationService = {
    add(message, options = {}) {
        let box = document.querySelector(".o_dwo_toasts");
        if (!box) {
            box = document.createElement("div");
            box.className = "o_dwo_toasts";
            document.body.appendChild(box);
        }
        const toast = document.createElement("div");
        toast.className = "o_notification o_dwo_toast alert alert-" + (options.type || "info") + " " + (options.className || "");
        toast.setAttribute("role", "alert");
        if (options.title) {
            const title = document.createElement("div");
            title.className = "o_notification_title font-weight-bold";
            title.textContent = options.title;
            toast.appendChild(title);
        }
        const body = document.createElement("div");
        body.className = "o_notification_content";
        body.textContent = String(message);
        toast.appendChild(body);
        const close = () => toast.remove();
        for (const button of options.buttons || []) {
            const el = document.createElement("button");
            el.type = "button";
            el.className = "btn btn-sm mt-2 mr-2 " + (button.primary ? "btn-primary" : "btn-secondary");
            el.textContent = button.name;
            el.addEventListener("click", () => {
                if (button.onClick) {
                    button.onClick();
                }
                close();
            });
            toast.appendChild(el);
        }
        const x = document.createElement("button");
        x.type = "button";
        x.className = "close o_dwo_toast_close";
        x.setAttribute("aria-label", "Close");
        x.innerHTML = "&times;";
        x.addEventListener("click", close);
        toast.insertBefore(x, toast.firstChild);
        box.appendChild(toast);
        if (!options.sticky) {
            window.setTimeout(close, 4000);
        }
        return close;
    },
};

const rpcService = (route, params) => ajax.jsonRpc(route, "call", params || {});

const started = {};
function startService(name) {
    if (!(name in started)) {
        const def = registry.category("services").get(name);
        started[name] = def.start(owl.Component.env, {
            dialog: dialogService,
            notification: notificationService,
            rpc: rpcService,
        });
    }
    return started[name];
}

function useService(name) {
    if (name === "dialog") {
        return dialogService;
    }
    if (name === "notification") {
        return notificationService;
    }
    if (name === "rpc") {
        return rpcService;
    }
    return startService(name);
}

return { useService, startService };
});

odoo.define("dwo_attpreview_core.luxon_lite", function () {
"use strict";
// Odoo 14 does not ship luxon (it comes with 15): the two things of it that the viewers use, on Intl.DateTimeFormat.
const FORMATS = {
    DATETIME_SHORT: { year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" },
    DATETIME_MED_WITH_WEEKDAY: {
        weekday: "short", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "numeric",
    },
};

class DateTime {
    constructor(date) {
        this.date = date;
        this.isValid = !Number.isNaN(date.getTime());
    }
    static fromSeconds(seconds) {
        return new DateTime(new Date(seconds * 1000));
    }
    static fromISO(value) {
        return new DateTime(new Date(value));
    }
    toLocaleString(format) {
        return new Intl.DateTimeFormat(undefined, format || FORMATS.DATETIME_SHORT).format(this.date);
    }
}
Object.assign(DateTime, FORMATS);

return { DateTime };
});
