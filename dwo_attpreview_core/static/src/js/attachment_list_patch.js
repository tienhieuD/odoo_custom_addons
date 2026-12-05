// Copyright 2026 Duotek. Licensed under the GNU Lesser General Public License v3.0 (LGPL-3).
// Files Odoo cannot show natively open the Attachment Preview dialog instead of doing nothing.
// Odoo 13: the chatter is jQuery (``mail.thread`` / ``mail.AttachmentBox``): a card is ``.o_attachment`` with an
// ``.o_image_box[data-id]``; Odoo gives the class ``o_attachment_view`` only to the files it shows itself (pictures, videos,
// PDF), so a click on the image of any other file is taken here (the download link and the delete cross are not touched).
odoo.define("dwo_attpreview_core.attachment_list_patch", function (require) {
"use strict";

const { dwoHolder } = require("dwo_attpreview_core.attachment_preview");

$(document).on("click", ".o_attachment .o_image_box:not(.o_attachment_view)", function (ev) {
    if ($(ev.target).closest(".o_attachment_download, .o_attachment_delete, .o_attachment_delete_cross").length) {
        return;
    }
    const id = parseInt($(ev.currentTarget).data("id"), 10);
    if (!Number.isInteger(id) || id <= 0) {
        return;
    }
    ev.preventDefault();
    ev.stopPropagation();
    dwoHolder.service.open(id);
});

return {};

});
