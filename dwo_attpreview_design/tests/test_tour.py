# Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
from odoo.tests import HttpCase, tagged
from odoo.tools import file_path


@tagged("post_install", "-at_install")
class TestDesignTour(HttpCase):
    browser_size = "1366,768"

    def test_01_open_psd_from_the_attachment_form(self):
        with open(file_path("dwo_attpreview_design/tests/files/voyage.psd"), "rb") as f:
            att = self.env["ir.attachment"].create({"name": "Voyage.psd", "raw": f.read()})
        # the sandboxed iframe (opaque origin) loads its scripts without cookies: in test mode Odoo ignores such
        # requests unless all requests are allowed
        self.http_request_allow_all = True
        self.start_tour("/web#action=base.action_attachment&id=%d&view_type=form" % att.id, "dwo_attpreview_design_tour", login="admin")
