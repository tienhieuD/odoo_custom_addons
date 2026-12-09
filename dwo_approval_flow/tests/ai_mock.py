# -*- coding: utf-8 -*-
"""A stand-in for the AI in tests: answers with a random valid flow (or the current flow with a small change), so the
tests never reach the network. Patched over ``dwo.approval.flow._ai_complete``."""
import json
import random
import re


def mock_complete(self, system, messages, flow=None):
    match = re.search(r"^existing_flow: (\{.*?\n\})\s*$", system, re.S | re.M)
    try:
        current = json.loads(match.group(1)) if match else None
    except ValueError:
        current = None
    return json.dumps(mock_flow(flow, current), indent=1)


def mock_edit(flow, data, rnd):
    """An edit: keep the flow, add one state (or recolor one in field mode)."""
    states, transitions = data["states"], data["transitions"]
    if flow.state_mode == "field" or not states:
        rnd.choice(states)["color"] = rnd.randint(1, 11)
    else:
        last = states[-1]
        key = "extra_review_%d" % rnd.randint(10, 99)
        states.append({"key": key, "name": "Extra review", "x": last.get("x", 0) + 220, "y": 170,
                       "color": 2, "visible": True})
        transitions.append({"name": "Send to extra review", "from": last["key"], "to": key, "color": 0,
                            "who": None, "rules": [], "actions": []})
    data["notes"] = ["Mock answer: your flow with a small random change."]
    return data


def mock_flow(flow, current=None):
    rnd = random.Random()
    if current:
        return mock_edit(flow, current, rnd)
    data = {"schema": "dwo_approval_flow/1", "name": flow.name or "AI suggested flow",
            "model": flow.model_name, "state_mode": flow.state_mode,
            "state_field": flow.state_field_id.name or "", "statusbar": "replace"}
    if flow.state_mode == "field" and flow.state_field_id:
        states = [{"key": flow._state_key(v, label), "name": label} for v, label in flow._field_values()]
    else:
        pool = ["Draft", "Submitted", "In review", "Approved by leader", "Approved by manager",
                "Waiting for finance", "Approved", "Rejected", "Cancelled"]
        names = ["Draft"] + sorted(rnd.sample(pool[1:7], rnd.randint(2, 4)), key=pool.index) + ["Rejected"]
        states = [{"key": re.sub(r"\W+", "_", n.lower()), "name": n} for n in names]
    colors = [0, 4, 2, 10, 10, 8, 1]
    for index, st in enumerate(states):
        st.update(x=10 + 220 * index, y=170, color=colors[min(index, len(colors) - 1)], visible=True)
    if states and states[-1]["name"] == "Rejected":
        states[-1].update(color=1, visible=False)
    transitions = []
    main = [s for s in states if s["name"] != "Rejected"]
    rejected = next((s for s in states if s["name"] == "Rejected"), None)
    for a, b in zip(main, main[1:]):
        who = None
        if a is not main[0]:
            who = {"approvers": [{"type": "group", "value": rnd.choice(["base.group_user", "base.group_system"])}],
                   "approvals": {"mode": "any", "n": 1}}
        transitions.append({"name": "Submit" if a is main[0] else "Approve", "from": a["key"], "to": b["key"],
                            "color": 0 if a is main[0] else 10, "who": who, "rules": [], "actions": []})
        if rejected and a is not main[0]:
            transitions.append({"name": "Reject", "from": a["key"], "to": rejected["key"], "color": 1,
                                "ask_reason": True, "who": who, "rules": [], "actions": []})
    if rejected and main:
        transitions.append({"name": "Reopen", "from": rejected["key"], "to": main[0]["key"], "color": 0,
                            "who": None, "rules": [], "actions": []})
    data.update(states=states, transitions=transitions, notes=["Mock answer: a random flow."])
    return data
