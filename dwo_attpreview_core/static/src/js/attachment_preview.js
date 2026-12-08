// Copyright 2026 Duotek. Licensed under the GNU Lesser General Public License v3.0 (LGPL-3).
// Odoo 17: rpc is a service (useService("rpc")), there is no @web/core/network/rpc function
odoo.define("dwo_attpreview_core.attachment_preview", function (require) {
"use strict";

const { onWillStart, useState } = require("dwo_attpreview_core.owl_compat");
const { Dialog } = require("@web/core/dialog/dialog");
const { download } = require("@web/core/network/download");
const { registry } = require("@web/core/registry");
const { _t } = require("@web/core/l10n/translation");
const { browser } = require("@web/core/browser/browser");
const { useService } = require("@web/core/utils/hooks");
const { dwoAttPreviewIconUrl } = require("dwo_attpreview_core.file_kind");

const PREVIEWABLE_MODES = ["native", "rendered"];
const ZOOM_MAX = 10; // image zoom: from fit (1) to 10x

function downloadUrlOf(attachmentId) {
    return `/web/content/${attachmentId}?download=true`;
}

/** The sentence of the toast (and of the in-dialog message) for a file that cannot be previewed. */
function dwoAttPreviewReason(info) {
    if (info.mode === "denied") {
        return _t("You are not allowed to see this file.");
    }
    if (info.reason === "viewer") {
        return _t("This file type can be previewed from the attachments, not yet from this field.");
    }
    if (info.mode === "error") {
        return info.error || _t("This file could not be displayed.");
    }
    return _t("No preview is available for this file type.");
}

// Odoo 15: Dialog is a base class (not a component to wrap): the preview is a subclass; its body is the template
// "dwo_attpreview_core.DialogBody", without header and footer.
class AttPreviewDialog extends Dialog {
    setup() {
        super.setup();
        this.rpc = useService("rpc");
        this.state = useState({
            attachmentId: this.props.attachmentId || 0,
            info: this.props.info || null,
            loading: false,
            fullscreen: false,
            noticeClosed: false,
        });
        onWillStart(async () => {
            if (!this.state.info) {
                this.state.info = await this.fetchInfo(this.state.attachmentId);
            }
        });
    }

    // the Dialog class copies its statics onto the instance in setup(): these two follow the state of the preview
    get fullscreen() {
        return this.state ? this.state.fullscreen : false;
    }
    set fullscreen(value) {}
    get contentClass() {
        return this.state ? this.previewContentClass : "";
    }
    set contentClass(value) {}

    fetchInfo(attachmentId) {
        return this.rpc("/dwo_attpreview/info", { attachment_id: attachmentId });
    }

    // --- display -------------------------------------------------------
    /** Engines that render in the browser register a component in "dwo_attpreview.viewers". */
    get viewerComponent() {
        const info = this.state.info;
        if (info && info.mode === "rendered") {
            const reg = registry.category("dwo_attpreview.viewers");
            return reg.contains(info.engine) ? reg.get(info.engine) : null;
        }
        return null;
    }

    get fileName() {
        return (this.state.info && this.state.info.name) || "";
    }

    get iconUrl() {
        return dwoAttPreviewIconUrl(this.fileName, this.state.info && this.state.info.mimetype);
    }

    get downloadUrl() {
        // a binary field gives its own URL (/web/content of the field); an attachment its id
        return (this.state.info && this.state.info.download_url) || downloadUrlOf(this.state.attachmentId);
    }

    /** URL of the original file for viewers that load it in the browser (only set for a binary field). */
    get fileUrl() {
        return (this.state.info && this.state.info.file_url) || "";
    }

    /** Props of an engine viewer; ``fileUrl`` only for a binary field (see viewerTakesFileUrl). */
    get viewerProps() {
        const props = {
            content: this.state.info.content,
            attachmentId: this.state.attachmentId,
            downloadUrl: this.downloadUrl,
        };
        if (this.fileUrl) {
            props.fileUrl = this.fileUrl;
        }
        // where the file comes from, for a viewer that previews the files inside it (see service.openPart)
        const viewer = this.viewerComponent;
        if (viewer && "source" in (viewer.props || {}) && this.state.info.source_ref) {
            props.source = this.state.info.source_ref;
        }
        return props;
    }

    get canOpenInTab() {
        return !!(this.state.info && this.state.info.mode === "native");
    }

    /** Warning of the engine for this kind of file (a translated string from the server), shown as a banner. */
    get notice() {
        return (this.state.info && this.state.info.notice) || "";
    }

    closeNotice() {
        this.state.noticeClosed = true;
    }

    get reason() {
        return dwoAttPreviewReason(this.state.info);
    }

    get nativeKind() {
        const mime = this.state.info.mimetype || "";
        if (mime === "application/pdf") return "pdf";
        if (mime.startsWith("video/")) return "video";
        if (mime.startsWith("audio/")) return "audio";
        return "image";
    }

    onDownload() {
        download({ data: {}, url: this.downloadUrl });
    }

    onOpenInTab() {
        browser.open(this.state.info.url, "_blank");
    }

    /** Width of the dialog by kind of file (``info.width``: wide, medium or narrow, given by the server). */
    get previewContentClass() {
        const width = (this.state.info && this.state.info.width) || "wide";
        return `o_dwo_ap_dialog o_dwo_ap_w_${["wide", "medium", "narrow"].includes(width) ? width : "wide"}`;
    }

    toggleFullscreen() {
        this.state.fullscreen = !this.state.fullscreen;
    }
    // --- image: the mouse wheel zooms around the pointer, a drag moves the zoomed image, a double click
    // zooms in (2x) or back to fit. Plain DOM on the <img> itself: a new image gets a new element (t-key).
    _zoomOf(img) {
        if (!img._dwoZoom) {
            img._dwoZoom = { scale: 1, x: 0, y: 0, drag: null };
        }
        return img._dwoZoom;
    }

    _zoomTo(img, scale, clientX, clientY) {
        const z = this._zoomOf(img);
        scale = Math.min(ZOOM_MAX, Math.max(1, scale));
        if (scale === 1) {
            z.x = z.y = 0;
        } else {
            // keep the point under the pointer where it is (transform-origin: 0 0)
            const rect = img.getBoundingClientRect();
            const left = rect.left - z.x;
            const top = rect.top - z.y;
            const px = (clientX - left - z.x) / z.scale;
            const py = (clientY - top - z.y) / z.scale;
            z.x = clientX - left - scale * px;
            z.y = clientY - top - scale * py;
        }
        z.scale = scale;
        img.style.transform = scale === 1 ? "" : `translate(${z.x}px, ${z.y}px) scale(${scale})`;
        img.classList.toggle("o_dwo_ap_zoomed", scale > 1);
    }

    onImageWheel(ev) {
        ev.preventDefault();
        const img = ev.currentTarget;
        this._zoomTo(img, this._zoomOf(img).scale * Math.exp(-ev.deltaY * 0.002), ev.clientX, ev.clientY);
    }

    onImageDblClick(ev) {
        const img = ev.currentTarget;
        this._zoomTo(img, this._zoomOf(img).scale > 1 ? 1 : 2, ev.clientX, ev.clientY);
    }

    onImagePointerDown(ev) {
        const img = ev.currentTarget;
        const z = this._zoomOf(img);
        if (z.scale <= 1 || ev.button !== 0) {
            return;
        }
        ev.preventDefault();
        z.drag = { x: ev.clientX - z.x, y: ev.clientY - z.y };
        try {
            img.setPointerCapture(ev.pointerId); // keep the drag when the pointer leaves the image
        } catch {
            // no active pointer with this id (a synthetic event): the drag still works over the image
        }
        img.classList.add("o_dwo_ap_dragging");
    }

    onImagePointerMove(ev) {
        const img = ev.currentTarget;
        const z = this._zoomOf(img);
        if (!z.drag) {
            return;
        }
        z.x = ev.clientX - z.drag.x;
        z.y = ev.clientY - z.drag.y;
        img.style.transform = `translate(${z.x}px, ${z.y}px) scale(${z.scale})`;
    }

    onImagePointerUp(ev) {
        const img = ev.currentTarget;
        this._zoomOf(img).drag = null;
        img.classList.remove("o_dwo_ap_dragging");
    }
}

AttPreviewDialog.size = "modal-xl";
AttPreviewDialog.renderHeader = false;
AttPreviewDialog.renderFooter = false;
AttPreviewDialog.bodyTemplate = "dwo_attpreview_core.DialogBody";

/**
 * A viewer registered in "dwo_attpreview.viewers" that loads the original file itself must declare a
 * ``fileUrl`` prop to be used for a binary field (there is no attachment id to give it then).
 */
function viewerTakesFileUrl(info) {
    if (info.mode !== "rendered") {
        return true;
    }
    const reg = registry.category("dwo_attpreview.viewers");
    if (!reg.contains(info.engine)) {
        return true; // shown by the dialog itself (html, text, image)
    }
    const props = reg.get(info.engine).props || {};
    return "fileUrl" in props;
}

/**
 * Service: this.env.services.dwo_attpreview.open(attachmentId, { ids })
 *          this.env.services.dwo_attpreview.openField({ model, resId, field, filenameField })
 * The server is asked first. A file that cannot be previewed (no engine, engine switched off, not allowed, refused
 * by the Core: too large, damaged archive...) opens no dialog: a toast says which file and why, with a Download
 * button. A failure that only the browser can see (a viewer that cannot draw the file) is shown inside the dialog.
 */
/**
 * Odoo 15: the legacy widgets (fields, lists, kanbans, the chatter models) do not get the services of the Owl
 * environment (``owl.Component.env`` is the legacy one): the service and the environment are kept here.
 */
// Odoo 14: the service starts the first time it is asked for (``owl.Component.env`` exists only once the web client runs)
const dwoHolder = {
    get service() {
        return require("@web/core/utils/hooks").startService("dwo_attpreview");
    },
    get env() {
        return owl.Component.env;
    },
};

registry.category("services").add("dwo_attpreview", {
    // Odoo 17: rpc comes from the rpc service
    dependencies: ["dialog", "notification", "rpc"],
    start(env, { dialog, notification, rpc }) {
        function toast(attachmentId, info, name) {
            const url = (info && info.download_url) || (attachmentId && downloadUrlOf(attachmentId));
            const fileName = (info && info.name) || name || "";
            // Odoo 17: no autocloseDelay option (fixed 4 s): a sticky toast closed after 10 s, as on 19
            const close = notification.add(dwoAttPreviewReason(info), {
                title: fileName || _t("Cannot preview this file"),
                type: "warning",
                className: "o_dwo_ap_toast",
                sticky: true,
                buttons: url
                    ? [{ name: _t("Download"), primary: true, onClick: () => download({ data: {}, url }) }]
                    : [],
            });
            browser.setTimeout(close, 10000);
        }
        const api = {
            /**
             * @param {number} attachmentId
             * @param {{ids?: number[]}} [options] ids: accepted but unused (no Previous/Next any more)
             * @returns {Promise<boolean>} true when the dialog opened
             */
            async open(attachmentId, { ids } = {}) {
                let info;
                try {
                    info = await rpc("/dwo_attpreview/info", { attachment_id: attachmentId });
                } catch {
                    info = { mode: "error", error: _t("The preview could not be loaded.") };
                }
                if (!PREVIEWABLE_MODES.includes(info.mode)) {
                    toast(attachmentId, info);
                    return false;
                }
                dialog.add(AttPreviewDialog, { attachmentId, info, ids });
                return true;
            },
            /**
             * Preview the file of a binary field of a saved record (any model, stored as an attachment or not).
             * @param {{model: string, resId: number, field: string, filenameField?: string}} params
             * @returns {Promise<boolean>} true when the dialog opened
             */
            async openField({ model, resId, field, filenameField }) {
                let info;
                try {
                    info = await rpc("/dwo_attpreview/field_info", {
                        model,
                        res_id: resId,
                        field,
                        filename_field: filenameField || null,
                    });
                } catch {
                    info = { mode: "error", error: _t("The preview could not be loaded.") };
                }
                const attachmentId = info.attachment_id || 0;
                if (PREVIEWABLE_MODES.includes(info.mode) && !attachmentId && !viewerTakesFileUrl(info)) {
                    // the viewer of this engine only knows how to load an attachment by id
                    info = { ...info, mode: "unsupported", reason: "viewer" };
                }
                if (!PREVIEWABLE_MODES.includes(info.mode)) {
                    toast(attachmentId, info);
                    return false;
                }
                dialog.add(AttPreviewDialog, { attachmentId, info });
                return true;
            },
            /**
             * Preview a file inside another file (an attachment of an email) in a dialog above the current
             * one (its width follows its own kind of file), with the engines installed. ``source``: the ``source_ref`` of the outer file (given
             * to a viewer that declares a ``source`` prop); ``path``: position(s) of the inner file, "2" or "2/0".
             * @returns {Promise<boolean>} true when the dialog opened
             */
            async openPart(source, path) {
                let info;
                try {
                    info = await rpc("/dwo_attpreview/part_info", { source, path: String(path) });
                } catch {
                    info = { mode: "error", error: _t("The preview could not be loaded.") };
                }
                if (PREVIEWABLE_MODES.includes(info.mode) && !viewerTakesFileUrl(info)) {
                    info = { ...info, mode: "unsupported", reason: "viewer" };
                }
                if (!PREVIEWABLE_MODES.includes(info.mode)) {
                    toast(0, info);
                    return false;
                }
                dialog.add(AttPreviewDialog, { attachmentId: 0, info });
                return true;
            },
            /** URL of the bytes of a file inside another file (see openPart). */
            partUrl(source, path, { download = true } = {}) {
                const params = new URLSearchParams();
                for (const key of ["attachment_id", "model", "res_id", "field", "filename_field"]) {
                    if (source && source[key]) {
                        params.set(key, source[key]);
                    }
                }
                params.set("path", String(path));
                params.set("download", download ? "true" : "false");
                return `/dwo_attpreview/part?${params.toString()}`;
            },
        };
        return api;
    },
});

return {dwoAttPreviewReason, AttPreviewDialog, dwoHolder};

});
