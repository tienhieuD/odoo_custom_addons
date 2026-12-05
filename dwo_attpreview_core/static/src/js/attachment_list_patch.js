// Copyright 2026 Duotek. Licensed under the GNU Lesser General Public License v3.0 (LGPL-3).
// Files Odoo cannot show natively open the Attachment Preview dialog instead of doing nothing.
// Odoo 14: the chatter card is the Owl component `mail/static/src/components/attachment/attachment.js`: a click on the
// image of a file that is not viewable would do nothing, so the component handles it.
odoo.define("dwo_attpreview_core.attachment_list_patch", function (require) {
"use strict";

const { patch } = require("web.utils");
const Attachment = require("mail/static/src/components/attachment/attachment.js");
const { dwoHolder } = require("dwo_attpreview_core.attachment_preview");

patch(Attachment, "dwo_attpreview_core/attachment", {
    _onClickImage(ev) {
        const attachment = this.attachment;
        if (attachment && !attachment.isViewable && !attachment.isTemporary && Number.isInteger(attachment.id)) {
            dwoHolder.service.open(attachment.id);
            return;
        }
        return this._super(...arguments);
    },
});

return {};

});
