# Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
from odoo.tests import HttpCase, tagged


@tagged("post_install", "-at_install")
class TestHeaderFilterTour(HttpCase):
    """The filter icons of the attachments list: checkboxes, quick dates, operators, and the facet in the search bar."""

    browser_size = "1366,768"  # Odoo 17 and older give Chrome "1366x768", which opens a small window

    def setUp(self):
        super().setUp()
        self.env["ir.attachment"].with_user(self.env.ref("base.user_admin")).create([
            {"name": "dwo-hf-a.txt", "datas": "YQ=="},
            {"name": "dwo-hf-b.txt", "datas": "Yg=="},
            {"name": "dwo-hf-link", "type": "url", "url": "https://example.com/"},
        ])

    def test_01_filters_and_search_bar(self):
        self.start_tour("/web#action=base.action_attachment", "dwo_listview_header_filter_tour", login="admin")
