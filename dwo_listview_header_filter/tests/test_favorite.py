# Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
import ast
import base64

from odoo.tests import HttpCase, tagged

KEY = "dwo_listview_header_filter"
ODD = "dwo-fav 'q\"\\ Việt"


@tagged("post_install", "-at_install")
class TestHeaderFilterFavorite(HttpCase):
    """Header filters kept in Favorites: saved, used again, split when changed, and ignored when not trustworthy."""

    # wide enough for the desktop search bar (facets and the favorites menu are folded on a small screen)
    browser_size = "1920,1080"

    def setUp(self):
        super().setUp()
        Attachment = self.env["ir.attachment"]
        self.odd = Attachment.create({"name": ODD, "type": "url", "url": "https://example.com/a"})
        Attachment.create({"name": "dwo-fav-b", "datas": base64.b64encode(b"b")})
        self.c = Attachment.create({"name": "dwo-fav-c", "type": "url", "url": "https://example.com/c"})
        self.url = "/web#action=base.action_attachment"

    def start_tour(self, url, tour, login):
        # Odoo 12 has no start_tour(): run the tour from the browser
        self.browser_js(url, "odoo.__DEBUG__.services['web_tour.tour'].run('%s')" % tour,
                        "odoo.__DEBUG__.services['web_tour.tour'].tours.%s.ready" % tour, login=login, timeout=180)

    def _context(self, name):
        flt = self.env["ir.filters"].search([("name", "=", name)])
        self.assertEqual(len(flt), 1)
        return flt, ast.literal_eval(flt.context)

    def test_01_save_and_use(self):
        self.start_tour(self.url, "dwo_listview_header_filter_favorite_save_tour", login="admin")
        flt, context = self._context("DwoFav1")
        data = context[KEY]
        self.assertEqual(data["v"], 1)
        self.assertEqual({c["field"] for c in data["cols"]}, {"name", "type"})
        name = next(c for c in data["cols"] if c["field"] == "name")
        self.assertEqual(name["state"]["value"], ODD, "the text typed comes back unchanged through Python")
        self.assertEqual(data["rest"], "[]")
        self.start_tour(self.url, "dwo_listview_header_filter_favorite_use_tour", login="admin")

        # the same columns with a group-by and a plain filter (the rest of the search), made by hand
        cols = data["cols"]
        rest = "[(\"id\", \"!=\", %d)]" % self.c.id
        name = next(c for c in cols if c["field"] == "name")
        name.update(state={"op": "ilike", "value": "dwo-fav"}, domain='[("name", "ilike", "dwo-fav")]',
                    description="Name: contains dwo-fav")
        domain = "[\"&\", \"&\", %s, %s, %s]" % (
            cols[0]["domain"][1:-1], cols[1]["domain"][1:-1], rest[1:-1])
        self.env["ir.filters"].create({
            "name": "DwoFavGroup", "model_id": "ir.attachment", "user_id": self.env.ref("base.user_admin").id,
            "domain": domain, "context": repr({"group_by": ["type"], KEY: dict(data, cols=cols, rest=rest, domain=domain)}),
        })
        self.start_tour(self.url, "dwo_listview_header_filter_favorite_group_tour", login="admin")

    def test_02_untrusted_favorites(self):
        domain = "[(\"type\", \"=\", \"url\")]"
        col = {"field": "type", "kind": "choice", "domain": domain, "description": "Type: URL",
               "state": {"values": [{"value": "url", "label": "URL"}], "notSet": False}}
        good = {"v": 1, "domain": domain, "cols": [col], "rest": "[]"}
        bad = {
            "DwoBadText": "junk",
            "DwoBadField": dict(good, cols=[dict(col, field="x_dwo_gone")]),
            "DwoBadDomain": dict(good, domain="[(\"type\", \"=\", \"binary\")]"),
            "DwoBadKind": dict(good, cols=[dict(col, kind="text")]),
            "DwoBadState": dict(good, cols=[dict(col, state={"values": "url"})]),
            "DwoBadVersion": dict(good, v=99),
        }
        admin = self.env.ref("base.user_admin")
        for name, value in bad.items():
            self.env["ir.filters"].create({
                "name": name, "model_id": "ir.attachment", "user_id": admin.id,
                "domain": domain, "context": repr({KEY: value}),
            })
        self.start_tour(self.url, "dwo_listview_header_filter_favorite_bad_tour", login="admin")
