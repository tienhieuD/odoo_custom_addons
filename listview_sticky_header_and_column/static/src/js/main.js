/** @odoo-module **/
import { patch } from "@web/core/utils/patch";
import { _t } from "@web/core/l10n/translation";
import { ListRenderer } from "@web/views/list/list_renderer";
import {
    onWillDestroy,
    onMounted,
    onPatched,
} from "@odoo/owl";

// Constants
const MODULE_KEY = 'listview_sticky_header_and_column';
// Every data header: field columns (`data-name`, `data-tooltip-delay`) and, defensively, any labelled header (`tabindex`).
// Excluded by class below: record selector (checkbox), handle, button columns and optional-columns cells.
const PIN_TARGET_SELECTOR = 'thead tr th[data-name], thead tr th[tabindex]';
const PIN_EXCLUDED_CLASSES = [
    'o_list_record_selector', 'o_list_controller', 'o_list_actions_header',
    'o_list_open_form_view', 'o_list_button', 'o_handle_cell',
];
const PIN_BUTTON_CLASS = 'display-on-hover js_pin_this_column';
const PIN_ICON_HTML = '<i class="fa fa-thumb-tack"></i>';
const PIN_MENU_CLASS = 'lshc-pin-menu';
// Under this width the right pin is switched off (the table needs the room)
const RIGHT_PIN_MIN_WIDTH = 768;
const SLEEP_DELAY = 300;
const MOUNTED_SLEEP_DELAY = 100;
let lshcUidCounter = 0;

/** First non-transparent background colour going up from `el` (Odoo 16 cells are transparent: sticky cells need an opaque one). */
function lshcOpaqueBackground(el) {
    while (el && el.nodeType === 1) {
        const c = getComputedStyle(el).backgroundColor;
        if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) {
            return c;
        }
        el = el.parentElement;
    }
    return '#fff';
}

patch(ListRenderer.prototype, "listview_sticky_header_and_column.ListRenderer", {
    // Define the patched method here
    setup() {
        this._super(...arguments);
        // Unique per renderer instance: several lists can live in one form view
        this.lshcUid = ++lshcUidCounter;

        onWillDestroy(() => {
            this.lshcClosePinMenu();
            this.lshcRemoveOldStyle();
        });

        onMounted(async () => {
            this.lshcMarkStickyHead();
            this.lshcRemoveOldStyle();
            if (this.lshcHasPin()) {
                await this.lshcFreezeColumnListView();
            }
            await this.lshcSleep(MOUNTED_SLEEP_DELAY);
            this.lshcAddPinButtons();
            this.lshcListenResize();
            this.lshcApplyWidths();
        });

        onPatched(() => {
            this.lshcAddPinButtons();
            // Odoo re-applies its own widths on every patch: put the remembered ones back
            this.lshcApplyWidths();
        });
    },

    /**
     * Custom config for this module
     * @param {'key' | 'viewKey'} name name of config
     * @returns {any}
     */
    lshcConfig(name) {
        // Lazy: 'key' is also needed on destroy, when the DOM (and so the field suffix) is gone
        if (name === 'key') {
            return MODULE_KEY;
        }
        return `${MODULE_KEY}__viewId_${this.env.config.viewId}${this.lshcGetFieldSuffix()}`;
    },

    /**
     * For a list embedded in a form (x2many field) return `__field_<name>` so that each list
     * remembers its own pinned column. Empty for a main list view (keeps the old key).
     * Must be called after mount (needs the DOM).
     * @returns {string}
     */
    lshcGetFieldSuffix() {
        const name = this.lshcGetRootElement()?.closest('.o_field_widget[name]')?.getAttribute('name');
        return name ? `__field_${name}` : '';
    },

    /**
     * Always-sticky header (even with no pinned column): class read by main.scss.
     * Not for a list embedded in a form (x2many): it keeps its own scrollbar.
     */
    lshcMarkStickyHead() {
        const el = this.lshcGetRootElement();
        if (el && !el.closest('.o_field_widget[name]')) {
            el.classList.add('lshc-sticky-head');
        }
    },

    /**
     * Sleep utility
     * @param {number} ms milliseconds to sleep
     * @returns {Promise}
     */
    lshcSleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    },

    /**
     * Get the root element of the list view
     * @returns {HTMLElement|null}
     */
    lshcGetRootElement() {
        return this.rootRef?.el || this.__owl__.bdom?.el || null;
    },

    /**
     * Add pin buttons to table headers
     */
    lshcAddPinButtons() {
        const el = this.lshcGetRootElement();
        if (!el) return;
        const thElements = el.querySelectorAll(PIN_TARGET_SELECTOR);
        thElements.forEach(th => {
            if (PIN_EXCLUDED_CLASSES.some(cls => th.classList.contains(cls))) return;
            if (!th.querySelector('.js_pin_this_column')) {
                const span = document.createElement('span');
                span.className = PIN_BUTTON_CLASS;
                span.innerHTML = PIN_ICON_HTML;
                span.addEventListener('click', this._onPinThisColumnClick.bind(this));
                th.appendChild(span);
            }
        });
        this.lshcMarkPinButtons();
    },

    /**
     * Light up the pin buttons of the columns that start/end a pinned zone, and give them a tooltip
     */
    lshcMarkPinButtons() {
        const el = this.lshcGetRootElement();
        if (!el) return;
        const left = this.lshcGetColumnIndex();
        const right = this.lshcGetRightKey();
        el.querySelectorAll(PIN_TARGET_SELECTOR).forEach(th => {
            const index = Array.prototype.indexOf.call(th.parentNode.children, th);
            const btn = th.querySelector('.js_pin_this_column');
            if (!btn) return;
            const active = (left !== null && left === index) || (right !== null && right === this.lshcWidthKey(th));
            btn.classList.toggle('lshc-active', active);
            btn.title = _t("Freeze columns");
        });
    },

    /**
     * Remove old styles
     */
    lshcRemoveOldStyle() {
        this.lshcResizeObserver?.disconnect();
        this.lshcResizeObserver = null;
        const styleName = this.lshcConfig('key');
        const styles = document.head.querySelectorAll(`style[name="${styleName}"][data-owner="${this.lshcUid}"]`);
        styles.forEach(style => style.remove());
    },

    /**
     * Click on the pin button of a header: open (or close) the menu Freeze left / Freeze right / Unfreeze
     * @param {Event} e click event
     */
    _onPinThisColumnClick(e) {
        e.stopPropagation();
        e.preventDefault();
        const th = e.target.closest('th');
        const wasOpen = this.lshcPinMenuTh === th;
        this.lshcClosePinMenu();
        if (!wasOpen) {
            this.lshcOpenPinMenu(th, th.querySelector('.js_pin_this_column'));
        }
    },

    lshcOpenPinMenu(th, anchor) {
        const columnIndex = Array.prototype.indexOf.call(th.parentNode.children, th);
        const isLeft = this.lshcGetColumnIndex() === columnIndex;
        const isRight = this.lshcGetRightKey() !== null && this.lshcGetRightKey() === this.lshcWidthKey(th);
        const items = [
            ['left', _t("Freeze left up to here"), isLeft, false],
        ];
        // On a narrow screen the table needs the room: no right freeze
        if (window.matchMedia(`(min-width: ${RIGHT_PIN_MIN_WIDTH}px)`).matches) {
            items.push(['right', _t("Freeze right from here"), isRight, false]);
        }
        // "Unfreeze" frees this column only (and the ones beyond it, up to the end of its zone); enabled inside a zone
        const leftIndex = this.lshcGetColumnIndex();
        const rightIndex = this.lshcRightIndex(th.parentNode);
        const inZone = (leftIndex !== null && columnIndex <= leftIndex) || (rightIndex !== null && columnIndex >= rightIndex);
        items.push(['unfreeze', _t("Unfreeze this column"), false, !inZone]);
        items.push(['unfreeze_all', _t("Unfreeze all"), false, !this.lshcHasPin()]);

        const menu = document.createElement('div');
        menu.className = PIN_MENU_CLASS;
        menu.setAttribute('role', 'menu');
        for (const [action, label, checked, disabled] of items) {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'lshc-pin-item' + (checked ? ' lshc-checked' : '');
            item.dataset.lshcAction = action;
            item.disabled = disabled;
            item.textContent = (checked ? '\u2713 ' : '') + label;
            item.addEventListener('click', async (ev) => {
                ev.stopPropagation();
                ev.preventDefault();
                this.lshcClosePinMenu();
                await this.lshcPinAction(action, th);
            });
            menu.appendChild(item);
        }
        document.body.appendChild(menu);
        const r = anchor.getBoundingClientRect();
        const w = menu.offsetWidth;
        menu.style.top = `${Math.round(r.bottom + 2)}px`;
        menu.style.left = `${Math.max(4, Math.min(window.innerWidth - w - 4, Math.round(r.right - w)))}px`;
        this.lshcPinMenu = menu;
        this.lshcPinMenuTh = th;
        // Close on any click elsewhere, scroll, resize or Escape
        const close = (ev) => {
            if (ev.type === 'keydown' && ev.key !== 'Escape') return;
            if (ev.type === 'mousedown' && menu.contains(ev.target)) return;
            if (ev.type === 'scroll' && menu.contains(ev.target)) return;
            this.lshcClosePinMenu();
        };
        const events = ['mousedown', 'scroll', 'resize', 'keydown'];
        events.forEach(name => window.addEventListener(name, close, true));
        this.lshcPinMenuCleanup = () => events.forEach(name => window.removeEventListener(name, close, true));
    },

    lshcClosePinMenu() {
        this.lshcPinMenu?.remove();
        this.lshcPinMenuCleanup?.();
        this.lshcPinMenu = null;
        this.lshcPinMenuTh = null;
        this.lshcPinMenuCleanup = null;
    },

    async lshcPinAction(action, th) {
        const columnIndex = Array.prototype.indexOf.call(th.parentNode.children, th);
        if (action === 'unfreeze_all') {
            this.lshcClearColumnIndex();
            this.lshcClearRightKey();
        } else if (action === 'unfreeze') {
            const leftIndex = this.lshcGetColumnIndex();
            const rightIndex = this.lshcRightIndex(th.parentNode);
            if (leftIndex !== null && columnIndex <= leftIndex) {
                // the left zone ends on the column before this one (nothing left of it: no pin)
                const prev = th.previousElementSibling;
                if (prev && this.lshcWidthKey(prev) !== null) {
                    this.lshcSaveColumnIndex(columnIndex - 1);
                } else {
                    this.lshcClearColumnIndex();
                }
            }
            if (rightIndex !== null && columnIndex >= rightIndex) {
                // the right zone starts on the next column (this was the last one: no pin)
                let next = th.nextElementSibling;
                while (next && this.lshcWidthKey(next) === null) next = next.nextElementSibling;
                if (next) {
                    this.lshcSaveRightKey(this.lshcWidthKey(next));
                } else {
                    this.lshcClearRightKey();
                }
            }
        } else if (action === 'left') {
            if (this.lshcGetColumnIndex() === columnIndex) {
                // Same column again: unpin (null = nothing pinned, never a sentinel like -1)
                this.lshcClearColumnIndex();
            } else {
                // The two zones must not overlap: the new pin wins
                const rightIndex = this.lshcRightIndex(th.parentNode);
                if (rightIndex !== null && rightIndex <= columnIndex) {
                    this.lshcClearRightKey();
                    this.lshcNotify(_t("Right freeze released: frozen zones cannot overlap."));
                }
                this.lshcSaveColumnIndex(columnIndex);
            }
        } else if (action === 'right') {
            const key = this.lshcWidthKey(th);
            if (key === null) return;
            if (this.lshcGetRightKey() === key) {
                this.lshcClearRightKey();
            } else {
                const leftIndex = this.lshcGetColumnIndex();
                if (leftIndex !== null && leftIndex >= columnIndex) {
                    this.lshcClearColumnIndex();
                    this.lshcNotify(_t("Left freeze released: frozen zones cannot overlap."));
                }
                this.lshcSaveRightKey(key);
            }
        }
        await this.lshcRefreshPins();
    },

    /**
     * Apply the pins after a change: freeze the zones, or give the widths back to Odoo when nothing is pinned
     */
    async lshcRefreshPins() {
        if (this.lshcHasPin()) {
            await this.lshcFreezeColumnListView();
        } else {
            this.lshcRemoveOldStyle();
            // Sticky is off: forget the remembered widths and go back to the Odoo widths
            this.lshcClearWidths();
            this.lshcResetOdooWidths();
        }
        this.lshcMarkPinButtons();
    },

    lshcNotify(message) {
        this.env.services.notification?.add(message, { type: 'info' });
    },

    lshcHasPin() {
        return this.lshcGetColumnIndex() !== null || this.lshcGetRightKey() !== null;
    },

    /**
     * Remembered "pin right": the key (field name) of the first column of the right zone, or null.
     * A key, not an index, so that showing/hiding optional columns does not move the zone.
     * @returns {string|null}
     */
    lshcGetRightKey() {
        const result = localStorage.getItem(`${this.lshcConfig('viewKey')}__right`);
        return result ? result : null;
    },

    lshcSaveRightKey(key) {
        localStorage.setItem(`${this.lshcConfig('viewKey')}__right`, key);
    },

    lshcClearRightKey() {
        localStorage.removeItem(`${this.lshcConfig('viewKey')}__right`);
    },

    /**
     * Position (among the cells of the header row) of the first column of the right zone
     * @param {HTMLElement} headerRow the `thead tr`
     * @returns {number|null} null when nothing is pinned right, or the column is not there any more
     */
    lshcRightIndex(headerRow) {
        const key = this.lshcGetRightKey();
        if (key === null) return null;
        const index = Array.from(headerRow.children).findIndex(th => this.lshcWidthKey(th) === key);
        return index < 0 ? null : index;
    },

    /**
     * Save column index to localStorage
     * @param {number} columnIndex
     */
    lshcSaveColumnIndex(columnIndex) {
        const key = this.lshcConfig('viewKey');
        localStorage.setItem(key, columnIndex);
    },

    /**
     * Forget the pinned column (removes the localStorage key)
     */
    lshcClearColumnIndex() {
        localStorage.removeItem(this.lshcConfig('viewKey'));
    },

    /**
     * Get saved column index from localStorage
     * @returns {number|null} null when no column is pinned (0 is a valid index: first column)
     */
    lshcGetColumnIndex() {
        const key = this.lshcConfig('viewKey');
        const result = localStorage.getItem(key);
        if (result === null || result === '') {
            return null;
        }
        const index = Number(result);
        if (!Number.isInteger(index) || index < 0) {
            // legacy "-1" left by older versions after an unpin, or garbage: nothing pinned
            localStorage.removeItem(key);
            return null;
        }
        return index;
    },

    /**
     * Key of a header in the remembered widths: the field name, else its position
     * @param {HTMLElement} th
     * @returns {string|null} null for the technical columns (checkbox, buttons, ...)
     */
    lshcWidthKey(th) {
        if (PIN_EXCLUDED_CLASSES.some(cls => th.classList.contains(cls))) {
            return null;
        }
        return th.dataset.name || `#${Array.prototype.indexOf.call(th.parentNode.children, th)}`;
    },

    lshcWidthsStorageKey() {
        return `${this.lshcConfig('viewKey')}__widths`;
    },

    /**
     * @returns {Object} remembered widths {key: px}; empty when none
     */
    lshcGetWidths() {
        try {
            const widths = JSON.parse(localStorage.getItem(this.lshcWidthsStorageKey()) || '{}');
            return widths && typeof widths === 'object' ? widths : {};
        } catch {
            return {};
        }
    },

    lshcClearWidths() {
        localStorage.removeItem(this.lshcWidthsStorageKey());
    },

    /**
     * Remember the widths of the columns, only while a column is pinned
     */
    lshcSaveWidths() {
        const el = this.lshcGetRootElement();
        if (!el || !this.lshcHasPin()) return;
        const widths = {};
        el.querySelectorAll('thead tr th').forEach(th => {
            const key = this.lshcWidthKey(th);
            if (key) widths[key] = Math.round(th.getBoundingClientRect().width);
        });
        localStorage.setItem(this.lshcWidthsStorageKey(), JSON.stringify(widths));
    },

    /**
     * Save the widths when the user lets go of a column resize handle
     */
    lshcListenResize() {
        const el = this.lshcGetRootElement();
        if (!el || el.dataset.lshcResize) return;
        el.dataset.lshcResize = '1';
        el.addEventListener('mousedown', (ev) => {
            if (!ev.target.closest?.('.o_resize')) return;
            const onUp = () => {
                window.removeEventListener('mouseup', onUp);
                // after Odoo's own pointerup handler has stored the final widths
                setTimeout(() => this.lshcSaveWidths(), 0);
            };
            window.addEventListener('mouseup', onUp);
        }, true); // capture: Odoo's own handle handler may stop the event
    },

    /**
     * Give the headers back to Odoo: forget the widths a user dragged (or that we applied)
     */
    lshcResetOdooWidths() {
        if (typeof this.columnWidths?.resetWidths === 'function') {
            // Odoo 19, 20
            this.columnWidths.resetWidths();
            return;
        }
        const table = this.lshcGetRootElement()?.querySelector('table');
        if (!table) return;
        table.style.width = '';
        table.querySelectorAll('thead tr th').forEach(th => {
            th.style.width = '';
            th.style.maxWidth = '';
        });
        if (typeof this.freezeColumnWidths === 'function') {
            // Odoo 17: widths are computed again from the content
            this.keepColumnWidths = false;
            this.columnWidths = null;
            this.freezeColumnWidths();
        } else {
            // Odoo 18: the list recomputes its widths when the window is resized
            window.dispatchEvent(new Event('resize'));
        }
    },

    /**
     * Put the remembered widths on the headers (only while a column is pinned)
     */
    lshcApplyWidths() {
        const el = this.lshcGetRootElement();
        const table = el?.querySelector('table');
        if (!table || !this.lshcHasPin()) return;
        const widths = this.lshcGetWidths();
        if (!Object.keys(widths).length || this.columnWidths?.resizing || this.resizing) return;
        const headers = Array.from(table.querySelectorAll('thead tr th'));
        let applied = false;
        headers.forEach(th => {
            const width = widths[this.lshcWidthKey(th)];
            if (Number.isFinite(width) && width > 0) {
                th.style.width = `${width}px`;
                applied = true;
            }
        });
        if (applied) {
            table.style.tableLayout = 'fixed';
            table.style.width = `${Math.floor(headers.reduce((sum, th) => sum + th.getBoundingClientRect().width, 0))}px`;
        }
    },

    /**
     * Freeze columns in the list view: the left zone (columns 0..left) and the right zone (right..last)
     */
    async lshcFreezeColumnListView() {
        const el = this.lshcGetRootElement();
        const styleName = this.lshcConfig('key');

        // Remove old styles
        this.lshcRemoveOldStyle();

        // Scope every rule to THIS list only
        el.dataset.lshcId = this.lshcUid;
        // List embedded in a form (x2many): it must keep its own scrollbar (overflow auto of
        // .table-responsive) because the form does not scroll horizontally for it.
        const isEmbedded = !!el.closest('.o_field_widget[name]');
        // `.o_content` for list views / x2many in forms, `.modal-body` for lists in dialogs
        const scope = `:is(.o_content, .modal-body) .table-responsive[data-lshc-id="${this.lshcUid}"]`;

        // Add preliminary styles
        const preStyles = `
            ${isEmbedded ? '' : `${scope} {
                overflow: visible;
            }`}
            ${scope} thead,
            ${scope} thead th {
                position: sticky !important;
                top: 0;
                background-color: var(--ListRenderer-thead-bg-color);
                z-index: 2;
            }
            ${scope} .o_data_row {
                position: relative;
            }
        `;
        const preStyleNode = document.createElement('style');
        preStyleNode.setAttribute('name', styleName);
        preStyleNode.setAttribute('data-owner', this.lshcUid);
        preStyleNode.textContent = preStyles;
        document.head.appendChild(preStyleNode);

        // Wait for DOM update
        await this.lshcSleep(SLEEP_DELAY);

        // Calculate offsets and create freeze styles
        const headerTableRow = el.querySelector('table thead tr');
        if (!headerTableRow) return;
        const allHeaders = Array.from(headerTableRow.children);
        const leftIndex = this.lshcGetColumnIndex();
        let rightIndex = this.lshcRightIndex(headerTableRow);
        if (rightIndex !== null && leftIndex !== null && rightIndex <= leftIndex) {
            rightIndex = null; // zones never overlap (the pin made last wins, see the click handlers)
        }
        const leftColumns = leftIndex === null ? [] : allHeaders.slice(0, leftIndex + 1);
        const rightColumns = rightIndex === null ? [] : allHeaders.slice(rightIndex);

        // `left` = sum of the widths of the previous pinned columns. Do not use `offsetLeft`:
        // once a column is sticky it reflects the scroll-shifted position, not the natural one.
        const baseBg = lshcOpaqueBackground(el);
        const buildLeftOffsets = () => {
            let acc = 0;
            return leftColumns.map(th => {
                const offset = acc;
                acc += th.getBoundingClientRect().width;
                return offset;
            });
        };
        // `right` = sum of the widths of the pinned columns after this one
        const buildRightOffsets = () => {
            let acc = 0;
            const offsets = new Array(rightColumns.length);
            for (let i = rightColumns.length - 1; i >= 0; i--) {
                offsets[i] = acc;
                acc += rightColumns[i].getBoundingClientRect().width;
            }
            return offsets;
        };
        // One block of rules per pinned column. `side` is 'left' or 'right'; `edge` marks the column next to the free
        // area (last of the left zone, first of the right zone): it gets the thin border.
        // The box-shadow value is built from plain strings: Odoo minifies the JS and would squeeze the spaces
        // out of the text parts of a template literal (`1px 0` -> `1px0`), which makes the whole value invalid.
        const rowColors = 'inset 0 0 0 9999px var(--table-bg-state, var(--table-bg-type, var(--table-accent-bg, transparent)))';
        const shadowOf = (side, edge) => {
            const sign = side === 'left' ? 1 : -1;
            // thin border + soft shadow on the edge next to the scrolling part
            return (edge ? [(-sign) + 'px 0 0 #dee2e6 inset', (6 * sign) + 'px 0 6px -4px rgba(0, 0, 0, 0.28)'] : [])
                .concat([rowColors]).join(', ');
        };
        const columnCss = (position, side, offset, edge) => `
                ${scope} table thead tr th:nth-child(${position}),
                ${scope} table tfoot tr td:nth-child(${position}),
                ${scope} table tbody tr.o_data_row td:nth-child(${position}) {
                    position: sticky;
                    ${side}: ${offset}px;
                    z-index: 1;
                    /* theme row colors (stripe/hover/focus); border and shadow only on the column next to the free area */
                    box-shadow: ${shadowOf(side, edge)};
                }
                ${scope} table tfoot tr td:nth-child(${position}),
                ${scope} table tbody tr.o_data_row td:nth-child(${position}) {
                    background-color: ${baseBg};
                }
                ${scope} table thead tr th:nth-child(${position}) {
                    top: 0;
                    z-index: 10;
                }
                /* A dropdown opened from a field in this row (e.g. a Many2one autocomplete) is
                   rendered as an absolutely-positioned child of this very cell, with its own
                   very high z-index (see web's autocomplete.scss) -- but sibling sticky <td>s
                   of the rows below still paint over it: browsers give position:sticky table
                   cells their own compositing layer, and layers with equal z-index can end up
                   ordered by paint/DOM order rather than by the dropdown's own (much higher)
                   z-index, since the dropdown's stacking context is nested one level deeper.
                   Raising the EDITED row's pinned cell above every other row's (same selector,
                   declared later so it wins the tie) lifts the dropdown along with it, without
                   having to detect "is a dropdown currently open" at all. */
                ${scope} table tbody tr.o_selected_row td:nth-child(${position}) {
                    z-index: 20;
                }
            `;
        const buildCss = () => {
            const left = buildLeftOffsets().map((offset, i) =>
                columnCss(i + 1, 'left', offset, i === leftColumns.length - 1)).join('');
            const right = buildRightOffsets().map((offset, i) =>
                columnCss(rightIndex + i + 1, 'right', offset, i === 0)).join('');
            // narrow screens: no right pin
            return left + (right ? `@media (min-width: ${RIGHT_PIN_MIN_WIDTH}px) { ${right} }` : '');
        };

        const newStyleNode = document.createElement('style');
        newStyleNode.setAttribute('name', styleName);
        newStyleNode.setAttribute('data-owner', this.lshcUid);
        newStyleNode.textContent = buildCss();
        document.head.appendChild(newStyleNode);

        // Recompute `left`/`right` whenever a pinned column is resized (e.g. drag & drop)
        this.lshcResizeObserver = new ResizeObserver(() => {
            newStyleNode.textContent = buildCss();
        });
        [...leftColumns, ...rightColumns].forEach(th => this.lshcResizeObserver.observe(th));
    }
});
