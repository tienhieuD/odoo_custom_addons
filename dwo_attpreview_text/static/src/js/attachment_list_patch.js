/** @odoo-module **/
// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
import { dwoHolder } from "@dwo_attpreview_core/js/attachment_preview";
import { registerInstancePatchModel } from "@mail/model/model_core";

// Odoo shows text files (text/plain, html, json, css, js) itself, as bare text in a frame. With this engine they open
// in the Attachment Preview dialog instead (syntax colours, tree, find...). The core opens the other files.
// Odoo 15: the chatter is drawn from the legacy messaging models: the click on the card or on the image of a text file
// is taken before the viewer of Odoo (the core handles the files Odoo cannot show at all).
function openText(card) {
    const attachment = card.attachment;
    if (!attachment || !attachment.isText || attachment.isUploading || !Number.isInteger(attachment.id)) {
        return false;
    }
    const ids = card.attachmentList.attachments
        .filter((a) => !a.isUploading && Number.isInteger(a.id))
        .map((a) => a.id);
    dwoHolder.service.open(attachment.id, { ids });
    return true;
}

for (const name of ["attachment_card", "attachment_image"]) {
    registerInstancePatchModel("mail." + name, "dwo_attpreview_text/" + name, {
        onClickImage() {
            if (openText(this)) {
                return;
            }
            return this._super(...arguments);
        },
    });
}
