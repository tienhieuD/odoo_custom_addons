# Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
from odoo.tests import HttpCase, tagged

# Odoo 12 has no start_tour(): run the tour from the browser
RUN = "odoo.__DEBUG__.services['web_tour.tour'].run('%s')"
READY = "odoo.__DEBUG__.services['web_tour.tour'].tours.%s.ready"


@tagged("post_install", "-at_install")
class TestHeaderFilterTour(HttpCase):
    """The filter icons of the attachments list: checkboxes, quick dates, operators, and the facet in the search bar."""

    browser_size = "1366,768"  # Odoo 17 and older give Chrome "1366x768", which opens a small window

    def setUp(self):
        super(TestHeaderFilterTour, self).setUp()
        self.env["ir.attachment"].sudo(self.env.ref("base.user_admin")).create([
            {"name": "dwo-hf-a.txt", "datas": "YQ=="},
            {"name": "dwo-hf-b.txt", "datas": "Yg=="},
            {"name": "dwo-hf-link", "type": "url", "url": "https://example.com/"},
        ])

    def test_01_filters_and_search_bar(self):
        tour = "dwo_listview_header_filter_tour"
        self.browser_js("/web#action=base.action_attachment", RUN % tour, READY % tour, login="admin", timeout=180)
