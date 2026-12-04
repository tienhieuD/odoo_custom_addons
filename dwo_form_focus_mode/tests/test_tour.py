# Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
from odoo.tests import HttpCase, tagged

# Odoo 12 has no start_tour(): run the tour from the browser
RUN = "odoo.__DEBUG__.services['web_tour.tour'].run('%s')"
READY = "odoo.__DEBUG__.services['web_tour.tour'].tours.%s.ready"


@tagged("post_install", "-at_install")
class TestFormFocusTour(HttpCase):
    """The three layouts of a form view and the shortcut; they only exist on forms that have a chatter."""

    browser_size = "1366,768"  # Odoo 17 and older give Chrome "1366x768", which opens a small window

    def _start(self, url, tour):
        self.browser_js(url, RUN % tour, READY % tour, login="admin", timeout=180)

    def test_01_layouts(self):
        if not self.env["ir.module.module"].search([("name", "=", "mail"), ("state", "=", "installed")]):
            self.skipTest("the layouts need a form with a chatter: Discuss (mail) is not installed")
        partner = self.env["res.partner"].create({"name": "Form focus"})
        self._start("/web#action=base.action_partner_form&id=%d&view_type=form" % partner.id, "dwo_form_focus_mode_tour")

    def test_02_form_without_chatter(self):
        """A form that has no chatter shows no button and no bar, even when a layout is remembered."""
        self._start("/web#action=base.action_country", "dwo_form_focus_mode_nochatter_tour")
