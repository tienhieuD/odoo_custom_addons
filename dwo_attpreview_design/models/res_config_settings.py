# -*- coding: utf-8 -*-
# Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
from odoo import fields, models


class ResConfigSettings(models.TransientModel):
    _inherit = "res.config.settings"

    dwo_attpreview_max_mb_design_psd = fields.Integer(
        string="Photoshop files (MB)", config_parameter="dwo_attpreview.max_mb.design_psd", default=200)
    dwo_attpreview_max_mb_design_vector = fields.Integer(
        string="Vector files (MB)", config_parameter="dwo_attpreview.max_mb.design_vector", default=50)
    dwo_attpreview_max_mb_design_other = fields.Integer(
        string="Other design files (MB)", config_parameter="dwo_attpreview.max_mb.design_other", default=100)
