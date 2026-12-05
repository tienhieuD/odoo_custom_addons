/** @odoo-module **/
// Copyright 2026 DuoTEK. Licensed under the Odoo Proprietary License v1.0 (OPL-1).
// A filtered column shows its icon next to the title, like text: the column is widened when both do not fit, and gets
// its width back when the filter is removed. The lists of Odoo have fixed column widths, so this is done on the DOM.
//
// ``th.dataset.dwoHfBase`` is the width the column had before it was filtered. It is what is restored, because Odoo
// computes the widths again (icon included) when the list is reloaded, and stops doing so once a column was dragged.

const scheduled = new WeakSet();
const watched = new WeakSet();

function setWidth(table, th, width) {
    const delta = width - th.getBoundingClientRect().width;
    if (table.style.width) {
        table.style.width = `${Math.round(parseFloat(table.style.width) + delta)}px`;
    }
    th.style.width = `${width}px`;
    if (th.style.maxWidth) {
        th.style.maxWidth = `${width}px`;
    }
}

/** To call before a column gets a filter: remember the width it has now. */
export function rememberColumnWidth(th) {
    if (th && !th.dataset.dwoHfBase) {
        th.dataset.dwoHfBase = th.getBoundingClientRect().width;
    }
}

/**
 * When the user lets go of a resize handle, the filtered columns go back to their own width before anyone reads the
 * widths (the sticky header module of DuoTEK remembers them then, and would keep a filtered column wide for ever), and
 * are widened again after. The column that was dragged keeps the width the user gave it.
 */
function watchResize(table) {
    if (watched.has(table)) {
        return;
    }
    watched.add(table);
    table.addEventListener(
        "pointerdown",
        (ev) => {
            const dragged = ev.target.closest(".o_resize")?.closest("th");
            if (!dragged) {
                return;
            }
            const onUp = () => {
                delete dragged.dataset.dwoHfBase;
                for (const th of table.querySelectorAll("thead th[data-dwo-hf-base]")) {
                    setWidth(table, th, Number(th.dataset.dwoHfBase));
                }
                setTimeout(() => scheduleColumnFit(table), 50);
            };
            window.addEventListener("pointerup", onUp, { capture: true, once: true });
        },
        true
    );
    // Odoo computes every width again for the new size of the window: what was remembered is out of date
    const onWindowResize = () => {
        if (!table.isConnected) {
            window.removeEventListener("resize", onWindowResize);
            return;
        }
        for (const th of table.querySelectorAll("thead th[data-dwo-hf-base]")) {
            delete th.dataset.dwoHfBase;
        }
    };
    window.addEventListener("resize", onWindowResize);
}

function fit(table) {
    for (const th of table.querySelectorAll("thead th[data-name]")) {
        const filtered = Boolean(th.querySelector(".o_dwo_hf_btn.o_dwo_hf_active"));
        th.classList.toggle("o_dwo_hf_filtered", filtered);
        if (!filtered) {
            // not while the popover is open: the filter is about to be applied
            if (th.dataset.dwoHfBase && !th.querySelector(".o_dwo_hf_btn[data-dwo-hf-open]")) {
                setWidth(table, th, Number(th.dataset.dwoHfBase));
                delete th.dataset.dwoHfBase;
            }
            continue;
        }
        const label = th.querySelector("div > span");
        const missing = label ? label.scrollWidth - label.clientWidth : 0;
        if (missing > 0) {
            // one pixel more: scrollWidth and clientWidth are rounded
            setWidth(table, th, th.getBoundingClientRect().width + missing + 1);
        }
    }
}

/** Fit the filtered columns of ``table`` in the next frame, after Odoo (and other modules) have set their widths. */
export function scheduleColumnFit(table) {
    if (!table) {
        return;
    }
    watchResize(table);
    if (scheduled.has(table)) {
        return;
    }
    scheduled.add(table);
    requestAnimationFrame(() => {
        scheduled.delete(table);
        if (table.isConnected) {
            fit(table);
        }
    });
}
