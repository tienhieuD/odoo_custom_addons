# Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
from unittest.mock import Mock

import base64
import odoo
from odoo import http
from odoo.tests import HttpCase, tagged
from odoo.addons.dwo_attpreview_core.tools import file_path


# Odoo 12 has no HttpCase.start_tour()
if not hasattr(HttpCase, "start_tour"):
    from odoo.addons.dwo_attpreview_core.tests.common import start_tour as _start_tour

    HttpCase.start_tour = _start_tour


class _AssetRouteWithoutTestCookie:
    """Odoo 16 (and 18) test mode only: after a browser tour starts, every request must carry the test cookie, else it
    is refused (400). The viewer runs in a sandboxed iframe with an opaque origin, so the browser sends no cookie with
    its requests to the public asset routes (the same happens in production, where they need none). Let those through;
    everything else keeps the strict check."""

    def check_test_cursor(self, operation):
        request = http.request
        if request and not isinstance(request, Mock) \
                and request.httprequest.path.startswith("/dwo_attpreview_") \
                and "/asset/" in request.httprequest.path \
                and odoo.modules.module.current_test == self:
            return
        return super().check_test_cursor(operation)


@tagged("post_install", "-at_install")
class TestBimTour(_AssetRouteWithoutTestCookie, HttpCase):
    browser_size = "1366,768"

    def test_01_open_ifc_from_the_attachment_form(self):
        with open(file_path("dwo_attpreview_bim/tests/files/office-building.ifc"), "rb") as f:
            att = self.env["ir.attachment"].create({"name": "Office building.ifc", "datas": base64.b64encode(f.read())})
        # the sandboxed iframe (opaque origin) loads its scripts without cookies: in test mode Odoo ignores such
        # requests unless all requests are allowed
        self.start_tour("/web#action=base.action_attachment&id=%d&view_type=form" % att.id, "dwo_attpreview_bim_tour", login="admin")
