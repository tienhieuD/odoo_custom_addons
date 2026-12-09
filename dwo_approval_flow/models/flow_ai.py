# -*- coding: utf-8 -*-
"""The "AI" button of the designer: describe a flow in words, get a JSON suggestion.

The model call is ``_ai_complete``: Odoo's own AI gateway (the one of the HTML editor). It gets the
system prompt and the messages and returns the text the AI answered. Around it: the prompt, the
checks (same code as Import) and one retry with the errors when the JSON is rejected.
"""
import json
import logging
import re

import requests

from odoo import api, models
from odoo.exceptions import AccessError, UserError
from odoo.tools import file_open

_logger = logging.getLogger(__name__)

PROMPT_FILE = "dwo_approval_flow/docs/AI_PROMPT.md"
PROMPT_START, PROMPT_END = "=== SYSTEM PROMPT START ===", "=== SYSTEM PROMPT END ==="
MAX_TRIES = 2  # with AI_TIMEOUT, well under the 120 s a worker is allowed
AI_TIMEOUT = 45  # seconds per call
DEFAULT_OLG_ENDPOINT = "https://olg.api.odoo.com"
MAX_FIELDS, MAX_GROUPS, MAX_USERS, MAX_OTHERS = 80, 60, 100, 40
RULE_TYPES = ("selection", "many2one", "boolean", "date", "datetime", "integer", "float", "monetary", "char")


class DwoApprovalFlow(models.Model):
    _inherit = "dwo.approval.flow"

    # ------------------------------------------------------------------
    # the prompt
    # ------------------------------------------------------------------
    @api.model
    def _ai_system_prompt(self):
        """The fixed part of the prompt: the text between the markers of docs/AI_PROMPT.md."""
        with file_open(PROMPT_FILE, "r") as handle:
            text = handle.read()
        # the markers sit alone on their line (the intro of the file also mentions them in the middle of a sentence)
        start, end = text.find("\n" + PROMPT_START + "\n"), text.find("\n" + PROMPT_END + "\n")
        if start < 0 or end < 0:
            return text
        return text[start + len(PROMPT_START) + 2:end].strip()

    def _ai_context(self, current=None):
        """The CONTEXT block: what this database offers for the model of the flow."""
        self.ensure_one()
        env, model = self.env, self.model_name
        lines = ["CONTEXT", "flow_name: %s" % (self.name or ""),
                 "model: %s (%s)" % (model, self.model_id.name),
                 "state_mode: %s" % self.state_mode,
                 "state_field: %s" % (self.state_field_id.name or "")]
        if self.state_mode == "field" and self.state_field_id:
            lines.append("field_states: " + ", ".join(
                "%s=%s" % (self._state_key(value, label), label) for value, label in self._field_values()))
        lines.append("existing_flow: %s" % (current or "none"))

        Model = env[model]
        info = Model.fields_get()
        lines += ["", "fields usable in rules (name | type | detail):"]
        count = 0
        for name, field in Model._fields.items():
            if count >= MAX_FIELDS:
                break
            if not field.store or field.type not in RULE_TYPES or name in ("id", "create_uid", "write_uid"):
                continue
            detail = ""
            if field.type == "selection":
                detail = ", ".join("'%s'=%s" % (key, label) for key, label in info[name].get("selection") or [])
            elif field.type == "many2one":
                detail = field.comodel_name
            lines.append("  %s | %s | %s" % (name, field.type, detail))
            count += 1

        lines += ["", "user fields on the model (usable in approver type \"field\" and in expressions):"]
        lines.append("  " + ", ".join(
            name for name, field in Model._fields.items()
            if field.type in ("many2one", "many2many") and field.comodel_name == "res.users") or "  none")

        Groups = env["res.groups"].sudo()
        lines += ["", "groups (xml_id | name):"]
        for group in Groups.search([("user_ids", "!=", False)], limit=MAX_GROUPS):
            xml_id = group.get_external_id().get(group.id)
            if xml_id:
                lines.append("  %s | %s" % (xml_id, group.full_name))
        lines += ["", "users (login | name):"]
        for user in env["res.users"].sudo().search([("share", "=", False)], limit=MAX_USERS):
            lines.append("  %s | %s" % (user.login, user.name))

        for title, comodel in (("mail templates for this model (xml_id | name):", "mail.template"),
                               ("server actions for this model (xml_id | name):", "ir.actions.server")):
            lines += ["", title]
            for rec in env[comodel].sudo().search([("model_id", "=", self.model_id.id)], limit=MAX_OTHERS):
                lines.append("  %s | %s" % (rec.get_external_id().get(rec.id) or rec.id, rec.name))
        return "\n".join(lines)

    # ------------------------------------------------------------------
    # the model call
    # ------------------------------------------------------------------
    @api.model
    def _ai_complete(self, system, messages, flow=None):
        """Send ``system`` and ``messages`` (``[{"role": ..., "content": ...}]``) to the AI, return its text.

        Odoo's own AI gateway, the one the HTML editor of Odoo uses (no key to set). It has no system role: the fixed
        prompt and the CONTEXT go in front of the first message. What leaves the server: that prompt (field, group,
        user, template and server action names, no record) and the person's request.
        """
        from odoo.addons.iap.tools import iap_tools  # imported here: the module does not depend on IAP
        params = self.env["ir.config_parameter"].sudo()
        endpoint = (params.get_param("html_editor.olg_api_endpoint") or params.get_param("web_editor.olg_api_endpoint")
                    or DEFAULT_OLG_ENDPOINT)
        turns = [dict(m) for m in messages]
        turns[0]["content"] = system + "\n\nREQUEST\n" + turns[0]["content"]
        try:
            response = iap_tools.iap_jsonrpc(endpoint + "/api/olg/1/chat", params={
                "prompt": turns[-1]["content"], "conversation_history": turns[:-1],
                "database_id": params.get_param("database.uuid")}, timeout=AI_TIMEOUT)
        except (AccessError, requests.RequestException):
            raise UserError(self.env._("The AI service cannot be reached. Try again later."))
        status = (response or {}).get("status")
        if status == "success":
            return response["content"]
        if status == "error_prompt_too_long":
            raise UserError(self.env._("The request is too long for the AI service. Say it in fewer words."))
        if status == "limit_call_reached":
            raise UserError(self.env._("The AI service refused the request: the limit of this database is reached. "
                                       "Try again later."))
        raise UserError(self.env._("The AI service could not answer. Try again later."))

    # ------------------------------------------------------------------
    # called by the designer
    # ------------------------------------------------------------------
    @api.model
    def ai_suggest(self, model_id, state_mode, state_field_id, request, current=None, flow_id=False):
        """Ask the AI for a flow. Returns ``{"errors": [...]}`` or ``{"graph": ..., "json": ..., "notes": [...]}``."""
        request = (request or "").strip()
        if not request:
            return {"errors": [self.env._("Describe the flow you want first.")]}
        flow = self.browse(flow_id) if flow_id else self.new({
            "model_id": model_id, "state_mode": state_mode, "state_field_id": state_field_id})
        if not flow.model_id:
            return {"errors": [self.env._("Pick the model of the flow first.")]}
        if flow.state_mode == "field" and not flow.state_field_id:
            return {"errors": [self.env._("Pick the State field first.")]}
        if current:
            try:
                current = self.graph_to_share(current)
            except (ValueError, KeyError):
                current = None
        system = self._ai_system_prompt() + "\n\n" + flow._ai_context(current)
        if current:
            request = ("Modify the existing flow (existing_flow in CONTEXT) according to this description. Keep the keys "
                       "of the states that remain and return the full JSON.\n\n" + request)
        messages = [{"role": "user", "content": request}]
        errors = []
        for _attempt in range(MAX_TRIES):
            try:
                answer = self._ai_complete(system, messages, flow)
            except UserError as error:
                return {"errors": [str(error)]}
            messages.append({"role": "assistant", "content": answer})
            text = re.sub(r"^```(?:json)?\s*|\s*```$", "", (answer or "").strip())
            result = self.share_to_graph(flow.model_id.id, flow.state_mode, flow.state_field_id.id or False,
                                         text, flow.id if flow_id else False)
            if "graph" in result:
                try:
                    notes = json.loads(text).get("notes") or []
                except ValueError:
                    notes = []
                return {"graph": result["graph"], "json": text, "notes": notes}
            errors = result["errors"]
            messages.append({"role": "user", "content": (
                "The JSON was rejected. Fix it and return the full JSON again. Errors:\n" + "\n".join(errors))})
        return {"errors": errors}
