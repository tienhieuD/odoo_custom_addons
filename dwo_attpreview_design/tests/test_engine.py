import base64
# Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
from odoo.exceptions import UserError
from odoo.tests import HttpCase, TransactionCase, tagged
from odoo.addons.dwo_attpreview_core.tools import file_path


# Odoo 16: HttpCase has no make_jsonrpc_request (added in 17)
if not hasattr(HttpCase, "make_jsonrpc_request"):
    import json as _json

    def _make_jsonrpc_request(self, route, params=None, headers=None):
        data = _json.dumps({"id": 0, "jsonrpc": "2.0", "method": "call", "params": params}).encode()
        headers = dict(headers or {}, **{"Content-Type": "application/json"})
        from odoo.tests.common import HOST, PORT
        response = self.opener.post("http://%s:%s%s" % (HOST, PORT, route), data=data, headers=headers, timeout=60)
        response.raise_for_status()
        decoded = response.json()
        if "error" in decoded:
            raise Exception(decoded["error"])
        return decoded.get("result")

    HttpCase.make_jsonrpc_request = _make_jsonrpc_request

# Odoo 14: HttpCase has no base_url()
if not hasattr(HttpCase, "base_url"):
    def _base_url(self):
        from odoo.tests.common import HOST
        from odoo.tools import config
        return "http://%s:%s" % (HOST, config["http_port"])

    HttpCase.base_url = _base_url

MODULE = "dwo_attpreview_design"
SAMPLES = ("psd", "ai", "svg", "sketch", "xd", "fig", "kra", "ora", "procreate", "cdr", "indd", "afdesign", "clip")


def _fixture(ext):
    with open(file_path("%s/tests/files/voyage.%s" % (MODULE, ext)), "rb") as f:
        return f.read()


@tagged("post_install", "-at_install")
class TestDesignEngine(TransactionCase):

    def setUp(self):
        super().setUp()
        self.engine = next(e for e in self.env["dwo.attpreview.engine"]._dwo_get_engines()
                           if e._dwo_engine_code == "design")

    def test_01_samples_are_accepted(self):
        for ext in SAMPLES:
            self.assertEqual(self.engine._dwo_render(_fixture(ext), "n." + ext.upper()), {"type": "text", "data": ext}, ext)
            self.assertEqual(self.env["dwo.attpreview.engine"]._dwo_find_engine("N." + ext.upper())._dwo_engine_code, "design")

    def test_02_wrong_content_is_refused(self):
        for ext in SAMPLES:
            for content in (b"", b"just a sentence " * 50):
                with self.assertRaises(UserError, msg=ext):
                    self.engine._dwo_render(content, "a." + ext)

    def test_03_advice_for_files_without_a_usable_preview(self):
        with self.assertRaises(UserError) as cm:
            self.engine._dwo_render(b"%!PS-Adobe-3.0\n" + b"x" * 100, "a.ai")
        self.assertIn("PDF", str(cm.exception.args[0]))
        with self.assertRaises(UserError) as cm:
            self.engine._dwo_render(b"fig-kiwi\x00" + b"x" * 100, "a.fig")
        self.assertIn("Figma", str(cm.exception.args[0]))

    def test_04_core_refuses_a_big_file_before_the_engine(self):
        self.env["ir.config_parameter"].sudo().set_param("dwo_attpreview.max_mb.design_psd", "0")
        att = self.env["ir.attachment"].create({"name": "n.psd", "datas": base64.b64encode(_fixture("psd"))})
        with self.assertRaises(UserError):
            self.env["dwo.attpreview.cache"]._render(att, self.engine)


@tagged("post_install", "-at_install")
class TestDesignRoutes(HttpCase):

    def test_01_asset_route_serves_only_the_viewer_and_its_libraries(self):
        for path, ok in (("viewer/viewer.html", True), ("viewer/viewer.js", True), ("lib/YWctcHNk/ag-psd.bundle.js", True),
                         ("lib/ZmZsYXRl/fflate.browser.js", True), ("lib/cGRmanM/pdf.min.mjs", True),
                         ("lib/cGRmanM/wasm/openjpeg.wasm", True), ("lib/YWctcHNk/LICENSE-ag-psd-MIT.txt", False),
                         ("../__manifest__.py", False), ("models/engine.py", False), ("tests/files/voyage.psd", False)):
            self.assertEqual(self.url_open("/dwo_attpreview_design/asset/" + path).status_code == 200, ok, path)
        res = self.url_open("/dwo_attpreview_design/asset/viewer/viewer.html")
        self.assertIn("default-src 'none'", res.headers["Content-Security-Policy"])
