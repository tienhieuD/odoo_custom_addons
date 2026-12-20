odoo.define("listview_sticky_header_and_column.tour", function (require) {
    "use strict";

    var tour = require("web_tour.tour");

    // Odoo 16 tour manager does not await an async `run`: split each async step in two (run, then wait for the flag)
    const ASYNC_DONE = "o-lshc-asyncDone";
    const isAsync = (fn) => typeof fn === "function" && fn.constructor.name === "AsyncFunction";
    const expandAsync = (steps) =>
        steps.flatMap((step) => {
            if (!isAsync(step.run)) {
                return [step];
            }
            const run = step.run;
            return [
                {
                    ...step,
                    run: function (helper) {
                        document.body.classList.remove(ASYNC_DONE);
                        window.__lshcAsyncError = null;
                        run.call(this, helper)
                            .catch((error) => {
                                window.__lshcAsyncError = error; console.error("[lshc] ASYNC ERROR " + (error && error.message));
                            })
                            .then(() => document.body.classList.add(ASYNC_DONE));
                    },
                },
                {
                    trigger: `body.${ASYNC_DONE}`,
                    in_modal: false,
                    isCheck: true,
                    run: () => {
                        if (window.__lshcAsyncError) {
                            throw window.__lshcAsyncError;
                        }
                    },
                },
            ];
        });

    const KEY = "listview_sticky_header_and_column";
    const LIST = ".o_action_manager .o_list_view";
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    function assert(cond, msg) {
        if (!cond) {
            throw new Error(`[lshc] ${msg}`);
        }
    }
    function near(a, b, tol, msg) {
        assert(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (tol ${tol})`);
    }
    async function waitFor(fn, msg, timeout = 5000) {
        const end = Date.now() + timeout;
        while (Date.now() < end) {
            const res = fn();
            if (res) {
                return res;
            }
            await sleep(50);
        }
        throw new Error(`[lshc] timeout: ${msg}`);
    }
    /** nearest ancestor that really scrolls on the given axis */
    function scroller(el, axis) {
        for (let n = el.parentElement; n; n = n.parentElement) {
            const cs = getComputedStyle(n);
            const ov = axis === "y" ? cs.overflowY : cs.overflowX;
            const overflowing = axis === "y" ? n.scrollHeight > n.clientHeight + 1 : n.scrollWidth > n.clientWidth + 1;
            if (/(auto|scroll)/.test(ov) && overflowing) {
                return n;
            }
        }
        return null;
    }
    function lshcKeys() {
        return Object.keys(localStorage).filter((k) => k.startsWith(KEY));
    }
    function clearKeys() {
        lshcKeys().forEach((k) => localStorage.removeItem(k));
    }
    function pinStyles() {
        return [...document.head.querySelectorAll(`style[name="${KEY}"]`)];
    }
    function th(root, name) {
        return root.querySelector(`thead th[data-name="${name}"]`);
    }
    function pinBtn(root, name) {
        return th(root, name)?.querySelector(".js_pin_this_column");
    }
    /** open the menu of a pin button and choose an action: left | right | unfreeze */
    async function menuAction(btn, action) {
        btn.click();
        const item = await waitFor(() => document.querySelector(`.lshc-pin-menu [data-lshc-action="${action}"]`), `menu item ${action}`);
        item.click();
        await sleep(700);
    }
    async function pin(root, name) {
        const btn = await waitFor(() => pinBtn(root, name), `pin button of ${name}`);
        await menuAction(btn, "left");
    }
    /** make the table clearly wider than the viewport so a horizontal scroll exists */
    async function widen(root) {
        root.querySelector("table").style.minWidth = "2600px";
        await sleep(200);
    }
    const rect = (el) => el.getBoundingClientRect();

    tour.register("lshc_header_sticky", { test: true }, expandAsync([
            { trigger: `${LIST} .o_data_row`, run: () => {} },
            {
                content: "header is sticky and stays at the top of the scroll area BEFORE any column is pinned",
                trigger: `${LIST} .o_data_row`,
                run: async () => {
                    clearKeys();
                    const root = document.querySelector(LIST);
                    assert(lshcKeys().length === 0 && pinStyles().length === 0, "a column is pinned: not the state to measure");
                    const thead = root.querySelector("thead");
                    assert(getComputedStyle(thead).position === "sticky", `thead not position: sticky (${getComputedStyle(thead).position})`);
                    assert(!/rgba\(.*,\s*0\)$|^transparent$/.test(getComputedStyle(thead).backgroundColor), "sticky thead must be opaque");
                    const sc = scroller(thead, "y");
                    assert(sc, "no vertical scroll area: not enough demo rows?");
                    near(rect(thead).top, rect(sc).top, 2, "header top before scroll");
                    const row0 = root.querySelector(".o_data_row");
                    sc.scrollTop = 400;
                    await sleep(300);
                    assert(sc.scrollTop > 100, `did not scroll (${sc.scrollTop})`);
                    near(rect(thead).top, rect(sc).top, 2, "header top after scroll");
                    assert(rect(row0).bottom <= rect(thead).bottom + 1, "first row should have scrolled under the header");
                    sc.scrollTop = 0;
                },
            },
    ]));

    tour.register("lshc_header_sticky_pinned", { test: true }, expandAsync([
            { trigger: `${LIST} .o_data_row`, run: () => {} },
            {
                content: "header is still sticky once a column is pinned",
                trigger: `${LIST} .o_data_row`,
                run: async () => {
                    clearKeys();
                    const root = document.querySelector(LIST);
                    await pin(root, "email");
                    const thead = root.querySelector("thead");
                    const cell = root.querySelector("thead th:not(.o_list_record_selector)");
                    assert(["sticky"].includes(getComputedStyle(thead).position) ||
                        getComputedStyle(cell).position === "sticky", "thead/th is not position: sticky");
                    const sc = scroller(thead, "y");
                    assert(sc, "no vertical scroll area: not enough demo rows?");
                    near(rect(thead).top, rect(sc).top, 2, "header top before scroll");
                    const row0 = root.querySelector(".o_data_row");
                    sc.scrollTop = 400;
                    await sleep(300);
                    assert(sc.scrollTop > 100, `did not scroll (${sc.scrollTop})`);
                    near(rect(thead).top, rect(sc).top, 2, "header top after scroll");
                    assert(rect(row0).bottom <= rect(thead).bottom + 1, "first row should have scrolled under the header");
                    sc.scrollTop = 0;
                    clearKeys();
                },
            },
    ]));

    tour.register("lshc_pin_buttons", { test: true }, expandAsync([
            { trigger: `${LIST} .o_data_row`, run: () => {} },
            {
                content: "one hidden pin button per sortable header, none on the checkbox header",
                trigger: `${LIST} .o_data_row`,
                run: async () => {
                    const root = document.querySelector(LIST);
                    await waitFor(() => pinBtn(root, "display_name"), "pin button");
                    const sortable = [...root.querySelectorAll("thead th[data-name]")];
                    assert(sortable.length >= 3, "expected several named headers");
                    const withBtn = sortable.filter((t) => t.querySelector(".js_pin_this_column"));
                    assert(withBtn.length >= 3, `pin buttons missing (${withBtn.length})`);
                    for (const t of withBtn) {
                        assert(t.querySelectorAll(".js_pin_this_column").length === 1, `duplicate pin button in ${t.dataset.name}`);
                    }
                    assert(!root.querySelector("thead th.o_list_record_selector .js_pin_this_column"), "pin button on checkbox header");
                    assert(getComputedStyle(withBtn[0].querySelector(".js_pin_this_column")).display === "none", "pin button should be hidden until hover");
                    // sorting re-renders the header: still exactly one button per header
                    th(root, "display_name").click();
                    await sleep(800);
                    const root2 = document.querySelector(LIST);
                    await waitFor(() => pinBtn(root2, "display_name"), "pin button after sort");
                    for (const t of root2.querySelectorAll("thead th[data-name]")) {
                        assert(t.querySelectorAll(".js_pin_this_column").length <= 1, `duplicate pin button after sort in ${t.dataset.name}`);
                    }
                },
            },
    ]));

    tour.register("lshc_pin_column", { test: true }, expandAsync([
            { trigger: `${LIST} .o_data_row`, run: () => {} },
            {
                content: "pin a column, scroll both ways and measure",
                trigger: `${LIST} .o_data_row`,
                run: async () => {
                    clearKeys();
                    const root = document.querySelector(LIST);
                    await widen(root);
                    await pin(root, "display_name");
                    // saved index = position of the th in the row (checkbox + avatar + name)
                    const idx = [...root.querySelectorAll("thead tr th")].indexOf(th(root, "display_name"));
                    const keys = lshcKeys();
                    assert(keys.length === 1 && !keys[0].includes("__field_"), `localStorage keys: ${keys}`);
                    assert(Number(localStorage.getItem(keys[0])) === idx, `saved index ${localStorage.getItem(keys[0])} != ${idx}`);
                    const styles = pinStyles();
                    // a pinned list owns two style nodes: the "pre" one (sticky thead) and the final one (freeze)
                    assert(styles.length === 2, `expected 2 style nodes, got ${styles.length}`);
                    assert(styles[0].dataset.owner === styles[1].dataset.owner, "style nodes of different owners");
                    assert(root.querySelector(".table-responsive").dataset.lshcId === styles[0].dataset.owner, "list not scoped to its style node");
                    // sticky left offsets are cumulative widths
                    const heads = [...root.querySelectorAll("thead tr th")].slice(0, idx + 1);
                    let acc = 0;
                    heads.forEach((h, i) => {
                        const cs = getComputedStyle(h);
                        assert(cs.position === "sticky", `th ${i} not sticky`);
                        near(parseFloat(cs.left), acc, 1, `left of th ${i}`);
                        assert(cs.zIndex === "10", `z-index of th ${i}: ${cs.zIndex}`);
                        acc += rect(h).width;
                    });
                    const cell = root.querySelector(`.o_data_row td:nth-child(${idx + 1})`);
                    assert(getComputedStyle(cell).position === "sticky", "pinned td not sticky");
                    const free = root.querySelector(`.o_data_row td:nth-child(${idx + 3})`);
                    assert(getComputedStyle(free).position !== "sticky", "unpinned td must not be sticky");

                    const sx = scroller(root.querySelector("table"), "x");
                    assert(sx, "no horizontal scroll area");
                    const left0 = rect(cell).left - rect(sx).left;
                    const freeX0 = rect(free).left;
                    sx.scrollLeft = 300;
                    await sleep(300);
                    assert(sx.scrollLeft > 100, `did not scroll horizontally (${sx.scrollLeft})`);
                    near(rect(cell).left - rect(sx).left, left0, 1.5, "pinned td moved on horizontal scroll");
                    near(rect(heads[idx]).left - rect(sx).left, left0, 1.5, "pinned th moved on horizontal scroll");
                    assert(freeX0 - rect(free).left > 100, "unpinned column should move with the scroll");

                    // header still on top while scrolling both ways
                    const sy = scroller(root.querySelector("table"), "y");
                    assert(sy, "no vertical scroll area");
                    sy.scrollTop = 400;
                    await sleep(300);
                    near(rect(root.querySelector("thead")).top, rect(sy).top, 2, "header top (both scrolls)");
                    near(rect(heads[idx]).top, rect(sy).top, 2, "pinned th top (both scrolls)");
                    near(rect(heads[idx]).left - rect(sx).left, left0, 1.5, "pinned th left (both scrolls)");
                    sx.scrollLeft = 0;
                    sy.scrollTop = 0;
                    clearKeys();
                },
            },
    ]));

    tour.register("lshc_unpin_column", { test: true }, expandAsync([
            { trigger: `${LIST} .o_data_row`, run: () => {} },
            {
                content: "pin then unpin the same column",
                trigger: `${LIST} .o_data_row`,
                run: async () => {
                    clearKeys();
                    const root = document.querySelector(LIST);
                    await pin(root, "email");
                    const idx = [...root.querySelectorAll("thead tr th")].indexOf(th(root, "email"));
                    const cell = () => root.querySelector(`.o_data_row td:nth-child(${idx + 1})`);
                    assert(getComputedStyle(cell()).position === "sticky", "column not pinned");
                    await pin(root, "email"); // second click = unpin
                    assert(pinStyles().length === 0, "style node still present after unpin");
                    assert(lshcKeys().length === 0, `localStorage keys left after unpin: ${lshcKeys()}`);
                    assert(getComputedStyle(cell()).position !== "sticky", "td still sticky after unpin");
                    assert(!root.querySelector("thead th:first-child") ||
                        getComputedStyle(root.querySelector("thead th:first-child")).left === "auto" ||
                        getComputedStyle(root.querySelector("thead th:first-child")).zIndex !== "10", "th still pinned after unpin");
                    clearKeys();
                },
            },
    ]));

    tour.register("lshc_pin_persist", { test: true }, expandAsync([
            { trigger: `${LIST} .o_data_row`, run: () => {} },
            {
                content: "pin a column",
                trigger: `${LIST} .o_data_row`,
                run: async () => {
                    clearKeys();
                    await pin(document.querySelector(LIST), "display_name");
                },
            },
            {
                content: "open a record",
                trigger: `${LIST} .o_data_row:first-child td:nth-child(2)`,
                run: "click",
            },
            { trigger: ".o_form_view", run: () => {} },
            {
                content: "back to the list",
                trigger: ".o_control_panel .breadcrumb-item:not(.active), .o_control_panel .o_back_button",
                run: "click",
            },
            { trigger: `${LIST} .o_data_row`, run: () => {} },
            {
                content: "the pinned column is restored from localStorage",
                trigger: `${LIST} .o_data_row`,
                run: async () => {
                    const root = document.querySelector(LIST);
                    const idx = [...root.querySelectorAll("thead tr th")].indexOf(th(root, "display_name"));
                    await waitFor(() => getComputedStyle(root.querySelector(`.o_data_row td:nth-child(${idx + 1})`)).position === "sticky",
                        "pinned column restored after remount");
                    await sleep(800);
                    const info = pinStyles().map((n) => `${n.dataset.owner}:${!!document.querySelector(`[data-lshc-id="${n.dataset.owner}"]`)}`);
                    assert(pinStyles().length === 2, `style nodes after remount: ${info} (leak?)`);
                    clearKeys();
                },
            },
    ]));

    tour.register("lshc_checkbox_optional", { test: true }, expandAsync([
            { trigger: `${LIST} .o_data_row`, run: () => {} },
            {
                content: "pin a column, select all rows with the checkbox column",
                trigger: `${LIST} .o_data_row`,
                run: async () => {
                    clearKeys();
                    const root = document.querySelector(LIST);
                    await pin(root, "display_name");
                    const box0 = root.querySelector("thead th:first-child");
                    assert(getComputedStyle(box0).position === "sticky", "checkbox header not sticky when pinned");
                    near(parseFloat(getComputedStyle(box0).left), 0, 0.5, "checkbox column left");
                    const all = root.querySelector("thead .o_list_record_selector input");
                    all.click();
                    await sleep(400);
                    const rows = root.querySelectorAll(".o_data_row").length;
                    assert(root.querySelectorAll(".o_data_row .o_list_record_selector input:checked").length === rows, "select-all did not select every row");
                    assert(document.querySelector(".o_selection_box, .o_list_selection_box, .o_cp_sidebar, .o_cp_action_menus"), "selection box missing");
                    all.click();
                    await sleep(300);
                },
            },
            {
                content: "open optional columns",
                trigger: `${LIST} .o_optional_columns_dropdown_toggle`,
                run: "click",
            },
            {
                content: "show the Tax ID column",
                trigger: ".o_optional_columns_dropdown .dropdown-item:contains('Tax ID')",
                run: "click",
            },
            {
                content: "new column has a pin button, pinned column kept its sticky left",
                trigger: `${LIST} thead th[data-name=vat]`,
                run: async () => {
                    const root = document.querySelector(LIST);
                    await waitFor(() => pinBtn(root, "vat"), "pin button on the new column");
                    const idx = [...root.querySelectorAll("thead tr th")].indexOf(th(root, "display_name"));
                    // legacy list: the table is rebuilt and the pin re-applied ~300ms later
                    await waitFor(() => {
                        const c = document.querySelector(`${LIST} .o_data_row td:nth-child(${idx + 1})`);
                        return c && getComputedStyle(c).position === "sticky";
                    }, "pinned column lost after optional column toggle");
                    assert(th(root, "vat").querySelectorAll(".js_pin_this_column").length === 1, "duplicate pin button");
                    clearKeys();
                },
            },
    ]));

    tour.register("lshc_o2m_form", { test: true }, expandAsync([
            { trigger: ".o_form_view .o_notebook", run: () => {} },
            {
                content: "open the Users tab",
                trigger: ".o_notebook .nav-link:contains('Users')",
                run: "click",
            },
            { trigger: ".o_field_widget[name=user_ids] .o_data_row, .o_field_widget[name=users] .o_data_row", run: () => {} },
            {
                content: "pin a column of the embedded list",
                trigger: ".o_field_widget[name=user_ids] .o_data_row, .o_field_widget[name=users] .o_data_row",
                run: async () => {
                    clearKeys();
                    const root = document.querySelector(".o_field_widget[name=user_ids]  .table-responsive, .o_field_widget[name=users]  .table-responsive");
                    assert(root, "embedded list not found");
                    // the very first column (index 0: an embedded list has no checkbox column)
                    const name = root.querySelector("thead th[data-name]").dataset.name;
                    assert(root.querySelector("thead tr th") === th(root, name), "first th is not a named column");
                    await pin(root, name);
                    const keys = lshcKeys();
                    assert(keys.length === 1 && /__field_(user_ids|users)$/.test(keys[0]), `localStorage keys: ${keys}`);
                    assert(localStorage.getItem(keys[0]) === "0", `saved index: ${localStorage.getItem(keys[0])}`);
                    const pinned = root.querySelector(".o_data_row td:nth-child(1)");
                    assert(getComputedStyle(pinned).position === "sticky", `first embedded column not pinned: pos=${getComputedStyle(pinned).position} styles=${pinStyles().length}`);
                    assert(getComputedStyle(th(root, name)).position === "sticky", "first embedded th not sticky");
                    // the embedded list keeps its own scrollbar (form does not scroll it)
                    assert(getComputedStyle(root).overflowX !== "visible", "embedded list lost its overflow");
                },
            },
            {
                content: "open the Access Rights tab (a second embedded list)",
                trigger: ".o_notebook .nav-link:contains('Access Rights')",
                run: "click",
            },
            { trigger: ".o_field_widget[name=access_ids] thead th, .o_field_widget[name=model_access] thead th", run: () => {} },
            {
                content: "the other embedded list is not affected",
                trigger: ".o_field_widget[name=access_ids] thead th, .o_field_widget[name=model_access] thead th",
                run: async () => {
                    await sleep(500);
                    const other = document.querySelector(".o_field_widget[name=access_ids]  .table-responsive, .o_field_widget[name=model_access]  .table-responsive");
                    assert(!other.dataset.lshcId, "second list wrongly scoped");
                    // legacy form: a hidden notebook tab keeps its list alive, so the two style nodes of the pinned list stay
                    assert(pinStyles().length === 2, `style nodes while the pinned list is kept in its hidden tab: ${pinStyles().length}`);
                    // NOTE (Odoo 15): the renderer's destroy() is not called when the form is left, so these two style nodes
                    // stay in <head> (scoped to a removed list: harmless). Not asserted here.
                    clearKeys();
                },
            },
    ]));

    tour.register("lshc_dialog", { test: true }, expandAsync([
            { trigger: ".o_form_view .o_field_widget[name=parent_id] input", run: () => {} },
            {
                content: "open the Many2one search dialog",
                trigger: ".o_form_view .o_field_widget[name=parent_id] input",
                run: "click",
            },
            {
                in_modal: false,
                trigger: ".ui-autocomplete .o_m2o_dropdown_option a:contains('Search More')",
                run: "click",
            },
            { in_modal: false,
                trigger: ".modal .o_list_view .o_data_row", run: () => {} },
            {
                content: "pin a column inside the dialog: it stays put on horizontal scroll, header sticky",
                in_modal: false,
                trigger: ".modal .o_list_view .o_data_row",
                run: async () => {
                    clearKeys();
                    const root = document.querySelector(".modal .o_list_view");
                    await widen(root);
                    const name = root.querySelector("thead th[data-name]").dataset.name;
                    await pin(root, name);
                    const idx = [...root.querySelectorAll("thead tr th")].indexOf(th(root, name));
                    const styles = pinStyles();
                    assert(styles.length === 2, `style nodes in dialog: ${styles.length}`);
                    const cell = root.querySelector(`.o_data_row td:nth-child(${idx + 1})`);
                    const head = th(root, name);
                    assert(getComputedStyle(cell).position === "sticky", "pinned dialog td not sticky");
                    assert(getComputedStyle(head).position === "sticky", "pinned dialog th not sticky");
                    const free = root.querySelector(`.o_data_row td:nth-child(${idx + 3})`);
                    assert(getComputedStyle(free).position !== "sticky", "unpinned dialog td must not be sticky");
                    const sx = scroller(root.querySelector("table"), "x");
                    assert(sx && sx.closest(".modal"), "no horizontal scroll area inside the dialog");
                    const left0 = rect(cell).left - rect(sx).left;
                    const freeX0 = rect(free).left;
                    sx.scrollLeft = 300;
                    await sleep(300);
                    assert(sx.scrollLeft > 100, `dialog did not scroll horizontally (${sx.scrollLeft})`);
                    near(rect(cell).left - rect(sx).left, left0, 1.5, "pinned dialog td moved on horizontal scroll");
                    near(rect(head).left - rect(sx).left, left0, 1.5, "pinned dialog th moved on horizontal scroll");
                    assert(freeX0 - rect(free).left > 100, "unpinned dialog column should move with the scroll");
                    // header stays on top of the dialog scroll area while scrolling down (the demo list is short: stretch the table)
                    root.querySelector("table").style.height = "2500px";
                    await sleep(200);
                    const sy = scroller(root.querySelector("table"), "y");
                    assert(sy && sy.closest(".modal"), "no vertical scroll area inside the dialog");
                    sy.scrollTop = 200;
                    await sleep(300);
                    assert(sy.scrollTop > 50, `dialog did not scroll vertically (${sy.scrollTop})`);
                    near(rect(root.querySelector("thead")).top, rect(sy).top, 2, "dialog header top after scroll");
                    near(rect(head).top, rect(sy).top, 2, "pinned dialog th top after scroll");
                    sx.scrollLeft = 0;
                    sy.scrollTop = 0;
                    root.querySelector("table").style.height = "";
                    clearKeys();
                },
            },
            {
                content: "pick a record in the dialog",
                in_modal: false,
                trigger: ".modal .o_list_view .o_data_row:first-child .o_data_cell",
                run: "click",
            },
            {
                content: "the record picked in the dialog is set on the form",
                trigger: ".o_form_view .o_field_widget[name=parent_id] input",
                run: async () => {
                    await waitFor(() => !document.querySelector(".modal") &&
                        document.querySelector(".o_field_widget[name=parent_id] input").value, "parent set after dialog");
                    clearKeys();
                },
            },
            {
                content: "discard the new record (no dirty form left behind)",
                trigger: ".o_form_button_cancel",
                run: "click",
            },
            {
                // Odoo 14 asks for confirmation before discarding a modified record
                content: "confirm the discard",
                in_modal: false,
                trigger: ".modal .modal-footer .btn-primary",
                run: "click",
            },
            { trigger: ".o_action_manager .o_kanban_view, .o_action_manager .o_list_view", run: () => {} },
    ]));

    tour.register("lshc_pin_first_column", { test: true }, expandAsync([
            { trigger: ".o_form_view .o_notebook", run: () => {} },
            {
                content: "open the Users tab",
                trigger: ".o_notebook .nav-link:contains('Users')",
                run: "click",
            },
            { trigger: ".o_field_widget[name=user_ids] .o_data_row, .o_field_widget[name=users] .o_data_row", run: () => {} },
            {
                content: "pin the first column (index 0), then unpin it",
                trigger: ".o_field_widget[name=user_ids] .o_data_row, .o_field_widget[name=users] .o_data_row",
                run: async () => {
                    clearKeys();
                    const root = document.querySelector(".o_field_widget[name=user_ids]  .table-responsive, .o_field_widget[name=users]  .table-responsive");
                    const name = root.querySelector("thead th[data-name]").dataset.name;
                    assert(root.querySelector("thead tr th") === th(root, name), "first th is not a named column");
                    const cell = () => root.querySelector(".o_data_row td:nth-child(1)");
                    assert(getComputedStyle(cell()).position !== "sticky", "first column pinned before any click");
                    await pin(root, name);
                    assert(getComputedStyle(cell()).position === "sticky", "first column (index 0) not pinned");
                    near(parseFloat(getComputedStyle(cell()).left), 0, 0.5, "first column left");
                    assert(pinStyles().length === 2, `style nodes after pin: ${pinStyles().length}`);
                    const key = lshcKeys()[0];
                    assert(localStorage.getItem(key) === "0", `saved index: ${localStorage.getItem(key)}`);
                    await pin(root, name); // second click = unpin
                    assert(getComputedStyle(cell()).position !== "sticky", "first column still pinned after unpin");
                    assert(pinStyles().length === 0, `style nodes after unpin: ${pinStyles().length}`);
                    assert(lshcKeys().length === 0, `localStorage keys left after unpin: ${lshcKeys()}`);
                    await pin(root, name); // and it can be pinned again
                    assert(getComputedStyle(cell()).position === "sticky", "first column not pinned again");
                    clearKeys();
                },
            },
    ]));

    tour.register("lshc_unpin_remount", { test: true }, expandAsync([
            { trigger: `${LIST} .o_data_row`, run: () => {} },
            {
                content: "pin then unpin a column",
                trigger: `${LIST} .o_data_row`,
                run: async () => {
                    clearKeys();
                    const root = document.querySelector(LIST);
                    await pin(root, "display_name");
                    const key = lshcKeys()[0];
                    assert(key, "nothing saved after pin");
                    await pin(root, "display_name");
                    assert(lshcKeys().length === 0, `keys left after unpin: ${lshcKeys()}`);
                    // an old version left "-1" behind after an unpin: it must not count as pinned
                    localStorage.setItem(key, "-1");
                },
            },
            {
                content: "open a record",
                trigger: `${LIST} .o_data_row:first-child td:nth-child(2)`,
                run: "click",
            },
            { trigger: ".o_form_view", run: () => {} },
            {
                content: "back to the list",
                trigger: ".o_control_panel .breadcrumb-item:not(.active), .o_control_panel .o_back_button",
                run: "click",
            },
            { trigger: `${LIST} .o_data_row`, run: () => {} },
            {
                content: "no leftover pin style, header still sticky, nothing pinned",
                trigger: `${LIST} .o_data_row`,
                run: async () => {
                    await sleep(800);
                    const root = document.querySelector(LIST);
                    await waitFor(() => pinBtn(root, "display_name"), "pin button after remount");
                    assert(pinStyles().length === 0, `style nodes after remount: ${pinStyles().length}`);
                    assert(lshcKeys().length === 0, `legacy -1 key not cleaned: ${lshcKeys()}`);
                    const idx = [...root.querySelectorAll("thead tr th")].indexOf(th(root, "display_name"));
                    assert(getComputedStyle(root.querySelector(`.o_data_row td:nth-child(${idx + 1})`)).position !== "sticky", "column pinned after unpin");
                    const first = getComputedStyle(root.querySelector("thead th:first-child"));
                    assert(first.left === "auto" || first.zIndex !== "10", "th still pinned after unpin");
                    // the always-sticky header still works
                    const thead = root.querySelector("thead");
                    const sc = scroller(thead, "y");
                    assert(sc, "no vertical scroll area");
                    sc.scrollTop = 400;
                    await sleep(300);
                    near(rect(thead).top, rect(sc).top, 2, "header top after remount + scroll");
                    sc.scrollTop = 0;
                    // and pinning still works after the unpin / remount
                    await widen(root);
                    await pin(root, "display_name");
                    assert(getComputedStyle(root.querySelector(`.o_data_row td:nth-child(${idx + 1})`)).position === "sticky", "cannot pin again after remount");
                    clearKeys();
                },
            },
    ]));

    // The row being edited (inline, e.g. a one2many) must stay above the pinned header cells and the pinned
    // cells of the other rows: its Many2one dropdown is a child of the pinned cell and opens over them.
    tour.register("lshc_edit_row_on_top", { test: true }, expandAsync([
            { trigger: ".o_form_view .o_notebook", run: () => {} },
            { content: "edit mode (the form of Odoo 15 opens read-only)", trigger: ".o_form_button_edit", run: "click" },
            { trigger: ".o_form_view.o_form_editable", run: () => {} },
            { content: "Access Rights tab", trigger: ".o_notebook .nav-link:contains('Access Rights')", run: "click" },
            { trigger: ".o_field_widget[name=access_ids] .o_data_row", run: () => {} },
            {
                content: "pin Group, edit a row, open its Many2one dropdown and measure what is on top",
                trigger: ".o_field_widget[name=access_ids] .o_data_row",
                run: async () => {
                    clearKeys();
                    const root = document.querySelector(".o_field_widget[name=access_ids] .table-responsive");
                    assert(root, "embedded list not found");
                    await widen(root);
                    await pin(root, "group_id");
                    const idx = [...root.querySelectorAll("thead tr th")].indexOf(th(root, "group_id"));
                    const sx = scroller(root.querySelector("table"), "x");
                    sx.scrollLeft = 200;
                    await sleep(300);
                    root.querySelector(".o_data_row:nth-child(3) td.o_data_cell:first-child").click(); // 14: data cells have no [name]
                    const sel = await waitFor(() => root.querySelector(".o_selected_row"), "edited row");
                    await sleep(500);
                    const z = (el) => parseInt(getComputedStyle(el).zIndex, 10);
                    const selCell = sel.querySelector(`td:nth-child(${idx + 1})`);
                    assert(getComputedStyle(selCell).position === "sticky", "edited pinned cell not sticky");
                    const otherCells = [...root.querySelectorAll(`.o_data_row:not(.o_selected_row) td:nth-child(${idx + 1})`)];
                    assert(otherCells.length >= 3, "not enough other rows");
                    otherCells.forEach((c) => assert(z(selCell) > z(c), `edited pinned cell z-index ${z(selCell)} <= other row's ${z(c)}`));
                    assert(z(selCell) > z(th(root, "group_id")), `edited pinned cell z-index ${z(selCell)} <= pinned header's ${z(th(root, "group_id"))}`);
                    // open the Many2one dropdown of the pinned cell and check what is really painted on top of it
                    const input = selCell.querySelector("input");
                    assert(input, "no Many2one input in the edited pinned cell");
                    input.focus();
                    input.value = "a";
                    input.dispatchEvent(new Event("input", { bubbles: true }));
                    input.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "a", which: 65, keyCode: 65 }));
                    const dd = await waitFor(() => [...document.querySelectorAll(".ui-autocomplete")].find((m) => m.offsetParent && m.querySelector("li")), "dropdown");
                    await sleep(500);
                    // only the items really visible inside the (scrollable) menu can be checked
                    const items = [...dd.querySelectorAll("li.ui-menu-item")].filter((it) => rect(it).bottom <= rect(dd).bottom + 1 && rect(it).top >= rect(dd).top - 1);
                    assert(items.length > 3, `dropdown items: ${items.length}`);
                    const head = rect(root.querySelector("thead"));
                    let overHeader = 0;
                    items.forEach((it) => {
                        const r = rect(it);
                        const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                        if (r.top < head.bottom && r.bottom > head.top) {
                            overHeader++;
                        }
                        assert(el && dd.contains(el), `dropdown item "${it.textContent.trim()}" is covered by <${el && el.tagName} class="${el && el.className}">`);
                    });
                    assert(overHeader || rect(dd).top > head.bottom, "the dropdown does not overlap the header: nothing measured");
                    clearKeys();
                },
            },
    ]));

    // ---- Order Lines (sale): every data header has one pin button, none on the handle ----------------------
    const OL = ".o_field_widget[name=order_line]";
    const labelOf = (t) => t.innerText.trim();
    // by text, or by data-name (Odoo 19 labels the product column "Product" or "product_id" depending on the groups; the field is product_id or product_template_id)
    const olHead = (root, label) => [...root.querySelectorAll("thead tr th")].find((t) => labelOf(t) === label || t.dataset.name === label || (label === "product_id" && /^product_(template_)?id$/.test(t.dataset.name || "")));

    tour.register("lshc_order_lines", { test: true }, expandAsync([
            { trigger: `${OL} .o_data_row`, run: () => {} },
            {
                content: "every data header of Order Lines has exactly one pin button (also those without data-name)",
                trigger: `${OL} .o_data_row`,
                run: async () => {
                    clearKeys();
                    const root = document.querySelector(`${OL} .table-responsive`);
                    await waitFor(() => olHead(root, "Quantity")?.querySelector(".js_pin_this_column"), "pin button on Quantity");
                    const ths = [...root.querySelectorAll("thead tr th")];
                    let labelled = 0;
                    for (const label of ["product_id", "Quantity", "Unit Price"]) {
                        const t = olHead(root, label);
                        assert(t, `no header ${label}`);
                        assert(t.querySelectorAll(".js_pin_this_column").length === 1, `${label}: pin buttons = ${t.querySelectorAll(".js_pin_this_column").length}`);
                    }
                    for (const t of ths) {
                        const n = t.querySelectorAll(".js_pin_this_column").length;
                        const excluded = t.matches(".o_handle_cell, .o_list_record_selector, .o_list_controller, .o_list_actions_header, .o_list_button, .o_list_open_form_view");
                        if (excluded || !labelOf(t) && !t.dataset.name) {
                            assert(n === 0, `pin button on a non-data header (class="${t.className}")`);
                        } else {
                            labelled++;
                            assert(n === 1, `header "${labelOf(t)}": ${n} pin buttons`);
                        }
                    }
                    assert(labelled >= 4, `only ${labelled} pinnable headers`);
                    assert(getComputedStyle(olHead(root, "Quantity").querySelector(".js_pin_this_column")).display === "none", "pin button should be hidden until hover");
                    // the (absolute) button is positioned against its header, as for named columns
                    assert(getComputedStyle(olHead(root, "Unit Price")).position !== "static", "header is not a positioning context for the button");
                },
            },
            {
                content: "pin Description, Quantity, Unit Price in turn: that column and all on its left stay, scrolling horizontally",
                trigger: `${OL} .o_data_row`,
                run: async () => {
                    const root = document.querySelector(`${OL} .table-responsive`);
                    await widen(root);
                    for (const label of ["product_id", "Quantity", "Unit Price"]) {
                        const heads = () => [...root.querySelectorAll("thead tr th")];
                        const idx = heads().indexOf(olHead(root, label));
                        assert(idx >= 1, `${label} index ${idx}`);
                        await menuAction(olHead(root, label).querySelector(".js_pin_this_column"), "left");
                        const keys = lshcKeys();
                        assert(keys.length === 1 && /__field_order_line$/.test(keys[0]), `localStorage keys: ${keys}`);
                        assert(Number(localStorage.getItem(keys[0])) === idx, `${label}: saved index ${localStorage.getItem(keys[0])} != ${idx}`);
                        heads().slice(0, idx + 1).forEach((h, i) => assert(getComputedStyle(h).position === "sticky" && getComputedStyle(h).zIndex === "10", `${label}: th ${i} not pinned`));
                        const cell = root.querySelector(`.o_data_row td:nth-child(${idx + 1})`);
                        const first = root.querySelector(".o_data_row td:nth-child(1)");
                        assert(getComputedStyle(cell).position === "sticky", `${label}: pinned td not sticky`);
                        const free = root.querySelector(`.o_data_row td:nth-child(${idx + 3})`);
                        assert(getComputedStyle(free).position !== "sticky", `${label}: column ${idx + 3} must not be pinned`);
                        const sx = scroller(root.querySelector("table"), "x");
                        assert(sx, "no horizontal scroll area");
                        const l0 = rect(cell).left - rect(sx).left, f0 = rect(first).left, x0 = rect(free).left;
                        sx.scrollLeft = 300;
                        await sleep(300);
                        assert(sx.scrollLeft > 100, `did not scroll (${sx.scrollLeft})`);
                        near(rect(cell).left - rect(sx).left, l0, 1.5, `${label}: pinned td moved`);
                        near(rect(first).left, f0, 1.5, `${label}: columns on the left of the pinned one moved`);
                        near(rect(heads()[idx]).left - rect(sx).left, l0, 1.5, `${label}: pinned th moved`);
                        assert(x0 - rect(free).left > 100, `${label}: unpinned column should move`);
                        sx.scrollLeft = 0;
                        await sleep(200);
                        // pinning another column replaces the first pin (never two pins)
                        assert(pinStyles().length === 2, `${label}: style nodes ${pinStyles().length}`);
                    }
                },
            },
            {
                content: "second click on the pinned column unpins it",
                trigger: `${OL} .o_data_row`,
                run: async () => {
                    const root = document.querySelector(`${OL} .table-responsive`);
                    await menuAction(olHead(root, "Unit Price").querySelector(".js_pin_this_column"), "left");
                    assert(pinStyles().length === 0, "style nodes left after unpin");
                    assert(lshcKeys().length === 0, `localStorage keys left: ${lshcKeys()}`);
                    const idx = [...root.querySelectorAll("thead tr th")].indexOf(olHead(root, "Unit Price"));
                    assert(getComputedStyle(root.querySelector(`.o_data_row td:nth-child(${idx + 1})`)).position !== "sticky", "td still sticky");
                    clearKeys();
                },
            },
    ]));

    /** the editable list of the Access Rights tab of a group form: its columns can be dragged (a plain list cannot, before Odoo 16) */
    const EDITABLE = ".o_field_widget[name=access_ids] .table-responsive, .o_field_widget[name=model_access] .table-responsive";
    const namedHeads = (root) => [...root.querySelectorAll("thead th[data-name]")];
    async function openAccessTab() {
        await waitFor(() => [...document.querySelectorAll(".o_notebook .nav-link")].find((n) => /Access Rights/.test(n.textContent)), "Access Rights tab");
        [...document.querySelectorAll(".o_notebook .nav-link")].find((n) => /Access Rights/.test(n.textContent)).click();
        return waitFor(() => { const r = document.querySelector(EDITABLE); return r && r.querySelector(".o_data_row") && r; }, "access rights list");
    }
    /** drag the resize handle of a column by dx pixels (what a user does with the mouse) */
    async function dragResize(root, header, dx) {
        const handle = await waitFor(() => header.querySelector(".o_resize"), "resize handle");
        const r = handle.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        const opts = (cx) => ({ bubbles: true, cancelable: true, clientX: cx, clientY: y, button: 0 });
        handle.dispatchEvent(new MouseEvent("mousedown", opts(x)));
        window.dispatchEvent(new MouseEvent("mousemove", opts(x + dx / 2)));
        window.dispatchEvent(new MouseEvent("mousemove", opts(x + dx)));
        window.dispatchEvent(new MouseEvent("mouseup", opts(x + dx)));
        await sleep(500);
    }
    const widthEl = (el) => Math.round(rect(el).width);
    const widthsKey = () => lshcKeys().find((k) => k.endsWith("__widths"));
    // the page is reloaded in the middle of the tour: keep the numbers in sessionStorage
const memo = {
    get width() { return Number(sessionStorage.getItem("lshcWidth")); },
    set width(v) { sessionStorage.setItem("lshcWidth", v); },
    get name() { return sessionStorage.getItem("lshcName"); },
    set name(v) { sessionStorage.setItem("lshcName", v); },
};
const groupForm = [{ trigger: ".o_form_view .o_notebook", run: () => {} }];

    tour.register("lshc_widths_remembered", { test: true }, expandAsync([
            ...groupForm,
            {
                content: "pin the first column of the editable list and drag the second one wider",
                trigger: ".o_form_view .o_notebook",
                run: async () => {
                    clearKeys();
                    const root = await openAccessTab();
                    const [first, second] = namedHeads(root);
                    await pin(root, first.dataset.name);
                    const before = widthEl(second);
                    await dragResize(root, second, 120);
                    const after = widthEl(th(root, second.dataset.name));
                    assert(after >= before + 80, `drag did not widen the column: ${before} -> ${after}`);
                    assert(widthsKey(), "widths were not stored while a column is pinned");
                    memo.width = after;
                    memo.name = second.dataset.name;
                },
            },
            {
                content: "reload the page: the list is built again from scratch",
                trigger: ".o_form_view .o_notebook",
                run: () => { document.querySelector(".o_action_manager").innerHTML = ""; window.location.reload(); },
            },
            { trigger: ".o_form_view .o_notebook", run: () => {} },
            {
                content: "the width is back",
                trigger: ".o_form_view .o_notebook",
                run: async () => {
                    // the first group of the list may be another one: the key is per field, not per record
                    const root = await openAccessTab();
                    await sleep(900);
                    near(widthEl(th(root, memo.name)), memo.width, 3, "remembered width");
                },
            },
            {
                content: "pinning another column keeps the widths, unpinning forgets them",
                trigger: ".o_form_view .o_notebook",
                run: async () => {
                    const root = document.querySelector(EDITABLE);
                    const [first, second] = namedHeads(root);
                    await pin(root, second.dataset.name);
                    near(widthEl(th(root, memo.name)), memo.width, 3, "width after pinning another column");
                    assert(widthsKey(), "widths were dropped when the pin moved");
                    await pin(root, second.dataset.name); // same column again = unpin
                    await sleep(500);
                    assert(!widthsKey(), "widths still stored after unpin");
                    assert(widthEl(th(root, memo.name)) < memo.width - 50, "width was not reset after unpin");
                    clearKeys();
                },
            },
    ]));

    tour.register("lshc_widths_not_stored_without_pin", { test: true }, expandAsync([
            ...groupForm,
            {
                content: "resizing without a pinned column stores nothing",
                trigger: ".o_form_view .o_notebook",
                run: async () => {
                    clearKeys();
                    const root = await openAccessTab();
                    await dragResize(root, namedHeads(root)[1], 100);
                    assert(!widthsKey(), "widths stored although nothing is pinned");
                },
            },
    ]));

    function rightKeys() {
        return lshcKeys().filter((k) => k.endsWith("__right"));
    }
    async function pinRight(root, name) {
        const btn = await waitFor(() => th(root, name)?.querySelector(".js_pin_this_column"), `pin button of ${name}`);
        await menuAction(btn, "right");
    }

    tour.register("lshc_pin_right", { test: true }, expandAsync([
            { trigger: `${LIST} .o_data_row`, run: () => {} },
            {
                content: "pin right: the column and the ones after it stay at the right edge; conflict and unpin",
                trigger: `${LIST} .o_data_row`,
                run: async () => {
                    clearKeys();
                    const root = document.querySelector(LIST);
                    await widen(root);
                    // two buttons per header, the right one is the rightmost
                    // the right zone is the last named column and what follows it (a zone wider than the viewport makes no sense)
                    const named = [...root.querySelectorAll("thead th[data-name]")];
                    const last = named[named.length - 1].dataset.name;
                    const firstName = named[0].dataset.name;
                    const h = th(root, last);
                    assert(h.querySelectorAll(".js_pin_this_column").length === 1, "pin button missing/duplicated");
                    assert(!h.querySelector(".js_pin_right_column"), "there must be one pin button only");
                    // the menu offers the three actions
                    h.querySelector(".js_pin_this_column").click();
                    await waitFor(() => document.querySelector(".lshc-pin-menu"), "pin menu");
                    const actions = [...document.querySelectorAll(".lshc-pin-menu [data-lshc-action]")].map((i) => i.dataset.lshcAction);
                    assert(actions.join() === "left,right,unfreeze,unfreeze_all", `menu items: ${actions}`);
                    assert(document.querySelector('.lshc-pin-menu [data-lshc-action="unfreeze"]').disabled
                        && document.querySelector('.lshc-pin-menu [data-lshc-action="unfreeze_all"]').disabled, "unfreeze should be disabled with nothing pinned");
                    document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
                    await sleep(100);
                    assert(!document.querySelector(".lshc-pin-menu"), "menu must close on an outside click");

                    await pinRight(root, last);
                    assert(rightKeys().length === 1 && localStorage.getItem(rightKeys()[0]) === last,
                        `saved right key: ${rightKeys().map((k) => localStorage.getItem(k))}`);
                    const heads = [...root.querySelectorAll("thead tr th")];
                    const idx = heads.indexOf(th(root, last));
                    const pinned = heads.slice(idx);
                    assert(pinned.length >= 1, "the right zone should hold the column and the ones after it");
                    // right offsets are the cumulative widths of the pinned columns after this one
                    let acc = 0;
                    for (let i = pinned.length - 1; i >= 0; i--) {
                        const cs = getComputedStyle(pinned[i]);
                        assert(cs.position === "sticky", `right th ${i} not sticky`);
                        near(parseFloat(cs.right), acc, 1, `right of th ${i}`);
                        acc += rect(pinned[i]).width;
                    }
                    const before = root.querySelector(`.o_data_row td:nth-child(${idx})`);
                    assert(getComputedStyle(before).position !== "sticky", "column before the right zone must not be sticky");
                    const cell = root.querySelector(`.o_data_row td:nth-child(${idx + 1})`);
                    assert(getComputedStyle(cell).position === "sticky", "pinned right td not sticky");
                    assert(th(root, last).querySelector(".js_pin_this_column").classList.contains("lshc-active"),
                        "pin button should be lit");

                    // horizontal scroll: the right zone keeps its distance to the right edge
                    const sx = scroller(root.querySelector("table"), "x");
                    assert(sx, "no horizontal scroll area");
                    sx.scrollLeft = 0;
                    await sleep(300);
                    const gap0 = rect(sx).right - rect(cell).right;
                    sx.scrollLeft = sx.scrollWidth;
                    await sleep(300);
                    near(rect(sx).right - rect(cell).right, gap0, 1.5,
                        `right zone moved on horizontal scroll (sx ${rect(sx).left}-${rect(sx).right}, scrollWidth ${sx.scrollWidth}, ` +
                        `widths ${pinned.map((x) => Math.round(rect(x).width))}, right css ${pinned.map((x) => getComputedStyle(x).right)})`);

                    // conflict: a left pin at or after the right column releases the right pin
                    await pin(root, last);
                    assert(rightKeys().length === 0, "the right pin must be released when a left pin reaches it");
                    assert(getComputedStyle(th(root, last)).position === "sticky", "left pin not applied");
                    // and the other way round
                    await pinRight(root, firstName);
                    assert(rightKeys().length === 1, "right pin not saved");
                    const leftKeys = lshcKeys().filter((k) => !k.endsWith("__right") && !k.endsWith("__widths"));
                    assert(leftKeys.length === 0, `the left pin must be released: ${leftKeys}`);

                    // unfreeze this column: the right zone starts on the next column
                    const names = [...root.querySelectorAll("thead th[data-name]")].map((x) => x.dataset.name);
                    await menuAction(th(root, firstName).querySelector(".js_pin_this_column"), "unfreeze");
                    assert(rightKeys().length === 1 && localStorage.getItem(rightKeys()[0]) === names[names.indexOf(firstName) + 1],
                        `right pin should move to the next column: ${rightKeys().map((k) => localStorage.getItem(k))}`);
                    // the column before the zone cannot be unfrozen
                    th(root, firstName).querySelector(".js_pin_this_column").click();
                    await waitFor(() => document.querySelector(".lshc-pin-menu"), "pin menu");
                    assert(document.querySelector('.lshc-pin-menu [data-lshc-action="unfreeze"]').disabled, "unfreeze must be disabled outside a zone");
                    document.querySelector('.lshc-pin-menu [data-lshc-action="unfreeze_all"]').click();
                    await sleep(700);
                    assert(rightKeys().length === 0, "right key not cleared");
                    assert(pinStyles().length === 0, `style nodes left: ${pinStyles().length}`);
                },
            },
    ]));

});
