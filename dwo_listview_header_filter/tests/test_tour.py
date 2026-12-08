# Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
from odoo.tests import HttpCase, tagged


@tagged("post_install", "-at_install")
class TestHeaderFilterTour(HttpCase):
    """The filter icons of the attachments list: checkboxes, quick dates, operators, and the facet in the search bar."""

    browser_size = "1366,768"

    def setUp(self):
        super().setUp()
        self.env["ir.attachment"].create([
            {"name": "dwo-hf-a.txt", "raw": b"a"},
            {"name": "dwo-hf-b.txt", "raw": b"b"},
            {"name": "dwo-hf-link", "type": "url", "url": "https://example.com/"},
        ])

    def test_01_filters_and_search_bar(self):
        self.start_tour("/web#action=base.action_attachment", "dwo_listview_header_filter_tour", login="admin")

    def test_02_contacts_list(self):
        self.env["res.partner"].create({"name": "dwo-hf-partner"})
        self.start_tour("/web#action=base.action_partner_form&view_type=list", "dwo_listview_header_filter_partner_tour",
                        login="admin")

    def test_03_invoices_list(self):
        # the invoices list has its own renderer (account_tree), with a template copied from the one of the lists
        if not self.env["ir.module.module"].search([("name", "=", "account"), ("state", "=", "installed")]):
            self.skipTest("account is not installed")
        partner = self.env["res.partner"].create({"name": "dwo-hf-customer"})
        # one draft invoice, so that the list is not the sample one
        self.env["account.move"].create({"move_type": "out_invoice", "partner_id": partner.id})
        self.start_tour("/web#action=account.action_move_out_invoice_type&view_type=list", "dwo_listview_header_filter_invoice_tour", login="admin")


@tagged("post_install", "-at_install")
class TestStickyCompatibility(HttpCase):
    """Installed together with the list sticky header and column freeze module of DuoTEK (skipped when it is not)."""

    browser_size = "1366,768"

    def test_01_with_sticky_header_and_column(self):
        sticky = self.env["ir.module.module"].search([
            ("name", "=", "listview_sticky_header_and_column"), ("state", "=", "installed")])
        if not sticky:
            self.skipTest("listview_sticky_header_and_column is not installed")
        self.env["ir.attachment"].create({"name": "dwo-hf-link", "type": "url", "url": "https://example.com/"})
        self.start_tour("/web#action=base.action_attachment", "dwo_listview_header_filter_sticky_tour", login="admin")
