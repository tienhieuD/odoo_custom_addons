// Copyright 2026 Duotek. Licensed under the GNU Lesser General Public License v3.0 (LGPL-3).
// Odoo 15 ships Owl 1 as the global `owl` (there is no "@odoo/owl" module as in 16+): the names of Owl 2 used by the
// components of this family are taken from here, so the other files keep the same imports.
odoo.define("dwo_attpreview_core.owl_compat", function (require) {
"use strict";

const { Component, tags } = owl;
const {
    onMounted,
    onPatched,
    onWillStart,
    onWillUnmount,
    onWillUpdateProps,
    useExternalListener,
    useRef,
    useState,
} = owl.hooks;

/** Owl 2 `markup(html)`: Owl 1 prints a `t-raw` string as HTML, so the string itself is enough. */
const markup = (html) => html;

return {Component, markup, onMounted, onPatched, onWillStart, onWillUnmount, onWillUpdateProps, tags, useExternalListener, useRef, useState};

});
