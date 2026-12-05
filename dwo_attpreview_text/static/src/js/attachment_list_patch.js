// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
// Odoo shows text files (text/plain, html, json, css, js) itself, as bare text in a frame. With this engine they open
// in the Attachment Preview dialog instead (syntax colours, tree, find...). The core opens the other files.
// Odoo 14: the chatter card is the Owl component `mail/static/src/components/attachment/attachment.js`.
odoo.define("dwo_attpreview_text.attachment_list_patch", function (require) {
"use strict";

const { patch } = require("web.utils");
const Attachment = require("mail/static/src/components/attachment/attachment.js");
const { dwoHolder } = require("dwo_attpreview_core.attachment_preview");

patch(Attachment, "dwo_attpreview_text/attachment", {
    _onClickImage(ev) {
        const attachment = this.attachment;
        if (attachment && attachment.isTextFile && !attachment.isTemporary && Number.isInteger(attachment.id)) {
            dwoHolder.service.open(attachment.id);
            return;
        }
        return this._super(...arguments);
    },
});

return {};

});
