# Copyright 2026 Duotek. Licensed under the GNU Lesser General Public License v3.0 (LGPL-3).
"""Helpers of the tests for Odoo 12, which has no ``new_test_user`` / ``start_tour`` / ``with_user``."""
import re


def new_test_user(env, login="", groups="base.group_user", context=None, **kwargs):
    """A user with the given groups (xml ids, comma separated): the helper of Odoo 13+."""
    group_ids = [(6, 0, [env.ref(g.strip()).id for g in groups.split(",")])]
    create_values = dict(kwargs, login=login, groups_id=group_ids)
    if not create_values.get("name"):
        create_values["name"] = "%s (%s)" % (login, groups)
    if not create_values.get("email"):
        create_values["email"] = login if re.match(r"[^@]+@[^@]+", login) else "%s.%s@example.com" % (login[0], login[1:])
    return env["res.users"].with_context(no_reset_password=True).create(create_values)


def start_tour(self, url_path, tour_name, step_delay=None, **kwargs):
    """``HttpCase.start_tour`` of Odoo 13+: the tour is run from the browser (the tours are in the backend assets)."""
    run = "odoo.__DEBUG__.services['web_tour.tour'].run('%s')" % tour_name
    ready = "odoo.__DEBUG__.services['web_tour.tour'].tours.%s.ready" % tour_name
    kwargs.setdefault("timeout", 180)
    return self.browser_js(url_path, run, ready, **kwargs)
