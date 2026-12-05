/** @odoo-module **/
// Copyright 2026 Duotek. Licensed under the GNU Lesser General Public License v3.0 (LGPL-3).
import { dwoHolder } from "@dwo_attpreview_core/js/attachment_preview";
import { registerInstancePatchModel } from "@mail/model/model_core";

// Files Odoo cannot show natively open the Attachment Preview dialog instead of doing nothing.
// Odoo 15: the chatter is drawn from the legacy messaging models (patched with registerInstancePatchModel): a click on
// the card or on the image of a file that is not viewable would do nothing, so the two models handle it.
function openPreview(card) {
    const attachment = card.attachment;
    if (!attachment || attachment.isViewable || attachment.isUploading || !Number.isInteger(attachment.id)) {
        return false;
    }
    const ids = card.attachmentList.attachments
        .filter((a) => !a.isUploading && Number.isInteger(a.id))
        .map((a) => a.id);
    dwoHolder.service.open(attachment.id, { ids });
    return true;
}

registerInstancePatchModel("mail.attachment_card", "dwo_attpreview_core/attachment_card", {
    onClickImage() {
        if (openPreview(this)) {
            return;
        }
        return this._super(...arguments);
    },
});

registerInstancePatchModel("mail.attachment_image", "dwo_attpreview_core/attachment_image", {
    onClickImage() {
        if (openPreview(this)) {
            return;
        }
        return this._super(...arguments);
    },
});
