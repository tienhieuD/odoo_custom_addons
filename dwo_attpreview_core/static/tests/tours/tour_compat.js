// Copyright 2026 Duotek. Licensed under the GNU Lesser General Public License v3.0 (LGPL-3).
// Odoo 17: the tour runner of 17 (jQuery) differs from the one of 18/19 (hoot). This file lets the tours keep the
// steps of 19 unchanged:
// - a step without `run` is clicked by 16/17 ("auto" action): it gets an empty `run` (18/19 only check it);
// - while a dialog is open, 17 looks for the trigger inside that dialog only, so selectors that start with `.modal`
//   or that target a toast would never match: every step searches the whole page (`in_modal: false`), as 18/19 do;
// - `run()` gets `this.$anchor` (jQuery) on 17: it also gets `this.anchor` (the element), as on 18/19;
// - `test: true` so that 17 never starts the tour by itself (onboarding mode).
// Odoo 16: tours are registered on the legacy tour manager (web_tour.tour)
odoo.define("dwo_attpreview_core.tour_compat", function (require) {
"use strict";

const tour = require("web_tour.tour");

const ASYNC_DONE = "o-dwo-ap-asyncDone";
const isAsync = (fn) => typeof fn === "function" && fn.constructor.name === "AsyncFunction";

function dwoTourSteps(steps) {
    // Odoo 16 does not await an async `run`: it becomes a step that starts it and a step that waits for the flag
    return steps.flatMap((step) => {
        const out = { in_modal: false, ...step };
        // Odoo 13: the "text" action sets the value and triggers a jQuery event, which the native listeners of Owl never
        // see: the value is set and a real `input` event is sent
        if (typeof out.run === "string" && /^text( |$)/.test(out.run)) {
            const typed = out.run.slice(5);
            out.run = function () {
                const el = this.$anchor[0];
                el.focus();
                el.value = typed;
                el.dispatchEvent(new Event("input", { bubbles: true }));
            };
        }
        if (out.run === undefined) {
            // Odoo 16 clicks a step without `run` (18/19 only check it): the step only waits for its trigger
            out.run = () => {};
        } else if (typeof out.run === "function") {
            const run = out.run;
            const call = function (helper) {
                try {
                    return run.call({ anchor: this.$anchor[0], $anchor: this.$anchor }, helper);
                } catch (e) {
                    // the tour manager of Odoo 15 hides the error of a `run`: it only says which step failed
                    console.error("[tour run error] " + (e && e.message ? e.message : e));
                    throw e;
                }
            };
            if (isAsync(run)) {
                out.run = function (helper) {
                    document.body.classList.remove(ASYNC_DONE);
                    window.__dwoApAsyncError = null;
                    call.call(this, helper)
                        .catch((error) => {
                            window.__dwoApAsyncError = error;
                        })
                        .then(() => document.body.classList.add(ASYNC_DONE));
                };
                return [
                    out,
                    {
                        content: "(wait for the previous step)",
                        trigger: "body." + ASYNC_DONE,
                        run() {
                            if (window.__dwoApAsyncError) {
                                throw window.__dwoApAsyncError;
                            }
                        },
                    },
                ];
            }
            out.run = call;
        }
        return [out];
    });
}

function dwoAddTour(name, def) {
    const { steps, ...options } = def;
    tour.register(name, { test: true, ...options }, dwoTourSteps(steps()));
}

return {dwoTourSteps, dwoAddTour};

});
