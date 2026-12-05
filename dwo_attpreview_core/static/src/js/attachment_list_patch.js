/** @odoo-module **/
// Copyright 2026 Duotek. Licensed under the GNU Lesser General Public License v3.0 (LGPL-3).
import { registerPatch } from "@mail/model/model_core";

// Files Odoo cannot show natively open the Attachment Preview dialog instead of doing nothing.
// Odoo 16: the chatter is drawn from the legacy messaging models (no `AttachmentList` component class to patch):
// a click on the card or on the image of a file that is not viewable would do nothing, so the two models handle it.
function openPreview(card) {
    const attachment = card.attachment;
    if (!attachment || attachment.isViewable || attachment.isUploading || !Number.isInteger(attachment.id)) {
        return false;
    }
    const ids = card.attachmentList.attachments
        .filter((a) => !a.isUploading && Number.isInteger(a.id))
        .map((a) => a.id);
    card.env.services.dwo_attpreview.open(attachment.id, { ids });
    return true;
}

registerPatch({
    name: "AttachmentCard",
    recordMethods: {
        onClickImage() {
            if (openPreview(this)) {
                return;
            }
            return this._super(...arguments);
        },
    },
});

registerPatch({
    name: "AttachmentImage",
    recordMethods: {
        onClickImage(ev) {
            if (openPreview(this)) {
                return;
            }
            return this._super(...arguments);
        },
    },
});
