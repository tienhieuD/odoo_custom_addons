odoo.define('listview_sticky_header_and_column.ListRenderer', function (require) {
    "use strict";

    var ListRenderer = require('web.ListRenderer');
    var localStorage = require('web.local_storage');
    var core = require('web.core');
    var _t = core._t;

    var MODULE_KEY = 'listview_sticky_header_and_column';
    var PIN_CLASS = 'js_pin_this_column';
    var MENU_CLASS = 'lshc-pin-menu';
    // Under this width the right freeze is switched off (the table needs the room)
    var RIGHT_MIN_WIDTH = 768;
    var uidCounter = 0;

    /** First non-transparent background colour found going up from `el` (white if none). */
    function opaqueBackground(el) {
        while (el && el.nodeType === 1) {
            var c = window.getComputedStyle(el).backgroundColor;
            if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) {
                return c;
            }
            el = el.parentElement;
        }
        return '#fff';
    }

    ListRenderer.include({
        init: function () {
            this._super.apply(this, arguments);
            // Unique per renderer: several lists can live in one form view
            this.lshcUid = ++uidCounter;
        },

        destroy: function () {
            this._lshcCloseMenu();
            this._lshcRemoveOldStyle();
            this._super.apply(this, arguments);
        },

        _renderView: function () {
            var self = this;
            return this._super.apply(this, arguments).then(function (result) {
                // the table is rebuilt on every render: remove the stale style and freeze again
                self._lshcRemoveOldStyle();
                self._lshcMarkStickyHead();
                setTimeout(function () {
                    if (self.isDestroyed && self.isDestroyed()) {
                        return;
                    }
                    if (self._lshcHasPin()) {
                        self._lshcFreezeColumnListView();
                    }
                    self._lshcMarkPinButtons();
                }, 300);
                return result;
            });
        },

        _renderHeaderCell: function (node) {
            var self = this;
            var $cell = this._super.apply(this, arguments);
            // every data header gets a pin button, but not the handle (drag to reorder) nor button columns
            if (node.tag === 'button' || (node.attrs && node.attrs.widget === 'handle') || $cell.hasClass('o_handle_cell') || $cell.hasClass('o_list_button')) {
                return $cell;
            }
            $('<span>', {class: 'display-on-hover ' + PIN_CLASS})
                .html('<i class="fa fa-thumb-tack"></i>')
                .on('click', function (e) {
                    e.stopPropagation();
                    e.preventDefault();
                    self._lshcToggleMenu($(e.currentTarget).closest('th'), e.currentTarget);
                })
                .appendTo($cell);
            return $cell;
        },

        // ------------------------------------------------------------------ helpers
        _lshcGetWrapper: function () {
            return this.$el.hasClass('table-responsive') ? this.$el : this.$('.table-responsive').first();
        },

        /** localStorage key: one per model, and per x2many field when the list lives inside a form */
        _lshcGetKey: function () {
            var parent = this.getParent();
            var field = (parent && parent.attrs && parent.name) ? '__field_' + parent.name : '';
            return MODULE_KEY + '__model_' + (this.state && this.state.model) + field;
        },

        /** Always-sticky header (even with no pinned column): class read by main.scss. Not for an x2many list in a form. */
        _lshcMarkStickyHead: function () {
            var parent = this.getParent();
            if (parent && parent.attrs && parent.name) {
                return;
            }
            this._lshcGetWrapper().addClass('lshc-sticky-head');
        },

        /** Saved column index; null when no column is pinned (0 is a valid index: the first column). */
        _lshcGetColumnIndex: function () {
            var key = this._lshcGetKey();
            var result = localStorage.getItem(key);
            if (result === null || result === '') {
                return null;
            }
            var index = Number(result);
            if (!Number.isInteger(index) || index < 0) {
                // legacy "-1" left by older versions after an unpin, or garbage: nothing pinned
                localStorage.removeItem(key);
                return null;
            }
            return index;
        },

        /** Forget the pinned column (removes the localStorage key). */
        _lshcClearColumnIndex: function () {
            localStorage.removeItem(this._lshcGetKey());
        },

        _lshcSaveColumnIndex: function (index) {
            localStorage.setItem(this._lshcGetKey(), index);
        },

        _lshcRemoveOldStyle: function () {
            if (this.lshcResizeObserver) {
                this.lshcResizeObserver.disconnect();
                this.lshcResizeObserver = null;
            }
            $('style[name="' + MODULE_KEY + '"][data-owner="' + this.lshcUid + '"]').remove();
        },

        /** Key of a header: the field name, else its position. null for technical columns (selector, handle, buttons). */
        _lshcWidthKey: function (th) {
            var $th = $(th);
            if ($th.is('.o_list_record_selector, .o_handle_cell, .o_list_button, .o_list_controller, .o_list_actions_header')) {
                return null;
            }
            return th.dataset.name || $th.data('name') || ('#' + $th.index());
        },

        // ------------------------------------------------------------------ right pin key
        /** Key of the column where the right zone starts (the field name, see _lshcWidthKey); null when none. */
        _lshcGetRightKey: function () {
            var value = localStorage.getItem(this._lshcGetKey() + '__right');
            return value === null || value === '' ? null : value;
        },

        _lshcSaveRightKey: function (key) {
            localStorage.setItem(this._lshcGetKey() + '__right', key);
        },

        _lshcClearRightKey: function () {
            localStorage.removeItem(this._lshcGetKey() + '__right');
        },

        _lshcHasPin: function () {
            return this._lshcGetColumnIndex() !== null || this._lshcGetRightKey() !== null;
        },

        /** Index of the first column of the right zone in the header row, null when none */
        _lshcRightIndex: function ($headRow) {
            var self = this;
            var key = this._lshcGetRightKey();
            if (key === null) {
                return null;
            }
            var found = null;
            $headRow.children('th').each(function (i) {
                if (found === null && self._lshcWidthKey(this) === key) {
                    found = i;
                }
            });
            return found;
        },

        _lshcNotify: function (message) {
            if (typeof this.displayNotification === 'function') {
                this.displayNotification({message: message, type: 'info'});
            } else if (typeof this.do_notify === 'function') {
                this.do_notify(_t("Freeze"), message);
            }
        },

        /** Light up the pin button of the columns that start/end a frozen zone */
        _lshcMarkPinButtons: function () {
            var self = this;
            if (!this.el) {
                return;
            }
            var left = this._lshcGetColumnIndex();
            var right = this._lshcGetRightKey();
            this.$('table thead tr').first().children('th').each(function (i) {
                var active = (left !== null && left === i) || (right !== null && right === self._lshcWidthKey(this));
                $(this).find('.' + PIN_CLASS).toggleClass('lshc-active', active).attr('title', _t("Freeze columns"));
            });
        },

        // ------------------------------------------------------------------ menu of the pin button
        _lshcToggleMenu: function ($th, anchor) {
            var wasOpen = this._lshcMenuTh && this._lshcMenuTh[0] === $th[0];
            this._lshcCloseMenu();
            if (!wasOpen) {
                this._lshcOpenMenu($th, anchor);
            }
        },

        _lshcOpenMenu: function ($th, anchor) {
            var self = this;
            var columnIndex = $th.index();
            var leftIndex = this._lshcGetColumnIndex();
            var rightIndex = this._lshcRightIndex($th.parent());
            var rightKey = this._lshcGetRightKey();
            var items = [['left', _t("Freeze left up to here"), leftIndex === columnIndex, false]];
            // On a narrow screen the table needs the room: no right freeze
            if (window.matchMedia('(min-width: ' + RIGHT_MIN_WIDTH + 'px)').matches) {
                items.push(['right', _t("Freeze right from here"), rightKey !== null && rightKey === this._lshcWidthKey($th[0]), false]);
            }
            // "Unfreeze this column" is enabled inside a frozen zone
            var inZone = (leftIndex !== null && columnIndex <= leftIndex) || (rightIndex !== null && columnIndex >= rightIndex);
            items.push(['unfreeze', _t("Unfreeze this column"), false, !inZone]);
            items.push(['unfreeze_all', _t("Unfreeze all"), false, !this._lshcHasPin()]);

            var menu = document.createElement('div');
            menu.className = MENU_CLASS;
            menu.setAttribute('role', 'menu');
            items.forEach(function (it) {
                var item = document.createElement('button');
                item.type = 'button';
                item.className = 'lshc-pin-item' + (it[2] ? ' lshc-checked' : '');
                item.setAttribute('data-lshc-action', it[0]);
                item.disabled = it[3];
                item.textContent = (it[2] ? '✓ ' : '') + it[1];
                item.addEventListener('click', function (ev) {
                    ev.stopPropagation();
                    ev.preventDefault();
                    self._lshcCloseMenu();
                    self._lshcPinAction(it[0], $th);
                });
                menu.appendChild(item);
            });
            document.body.appendChild(menu);
            var r = anchor.getBoundingClientRect();
            var w = menu.offsetWidth;
            menu.style.top = Math.round(r.bottom + 2) + 'px';
            menu.style.left = Math.max(4, Math.min(window.innerWidth - w - 4, Math.round(r.right - w))) + 'px';
            this._lshcMenu = menu;
            this._lshcMenuTh = $th;
            // Close on any click elsewhere, scroll, resize or Escape
            var close = function (ev) {
                if (ev.type === 'keydown' && ev.key !== 'Escape') {
                    return;
                }
                if ((ev.type === 'mousedown' || ev.type === 'scroll') && menu.contains(ev.target)) {
                    return;
                }
                self._lshcCloseMenu();
            };
            var events = ['mousedown', 'scroll', 'resize', 'keydown'];
            events.forEach(function (name) {
                window.addEventListener(name, close, true);
            });
            this._lshcMenuCleanup = function () {
                events.forEach(function (name) {
                    window.removeEventListener(name, close, true);
                });
            };
        },

        _lshcCloseMenu: function () {
            if (this._lshcMenu && this._lshcMenu.parentNode) {
                this._lshcMenu.parentNode.removeChild(this._lshcMenu);
            }
            if (this._lshcMenuCleanup) {
                this._lshcMenuCleanup();
            }
            this._lshcMenu = null;
            this._lshcMenuTh = null;
            this._lshcMenuCleanup = null;
        },

        _lshcPinAction: function (action, $th) {
            var columnIndex = $th.index();
            var leftIndex = this._lshcGetColumnIndex();
            var rightIndex = this._lshcRightIndex($th.parent());
            if (action === 'unfreeze_all') {
                this._lshcClearColumnIndex();
                this._lshcClearRightKey();
            } else if (action === 'unfreeze') {
                if (leftIndex !== null && columnIndex <= leftIndex) {
                    // the left zone ends on the column before this one (nothing left of it: no freeze)
                    var $prev = $th.prev('th');
                    if ($prev.length && this._lshcWidthKey($prev[0]) !== null) {
                        this._lshcSaveColumnIndex(columnIndex - 1);
                    } else {
                        this._lshcClearColumnIndex();
                    }
                }
                if (rightIndex !== null && columnIndex >= rightIndex) {
                    // the right zone starts on the next column (this was the last one: no freeze)
                    var $next = $th.next('th');
                    while ($next.length && this._lshcWidthKey($next[0]) === null) {
                        $next = $next.next('th');
                    }
                    if ($next.length) {
                        this._lshcSaveRightKey(this._lshcWidthKey($next[0]));
                    } else {
                        this._lshcClearRightKey();
                    }
                }
            } else if (action === 'left') {
                if (leftIndex === columnIndex) {
                    // same column again: unfreeze (null = nothing frozen, never a sentinel like -1)
                    this._lshcClearColumnIndex();
                } else {
                    // the two zones must not overlap: the new freeze wins
                    if (rightIndex !== null && rightIndex <= columnIndex) {
                        this._lshcClearRightKey();
                        this._lshcNotify(_t("Right freeze released: frozen zones cannot overlap."));
                    }
                    this._lshcSaveColumnIndex(columnIndex);
                }
            } else if (action === 'right') {
                var key = this._lshcWidthKey($th[0]);
                if (key === null) {
                    return;
                }
                if (this._lshcGetRightKey() === key) {
                    this._lshcClearRightKey();
                } else {
                    if (leftIndex !== null && leftIndex >= columnIndex) {
                        this._lshcClearColumnIndex();
                        this._lshcNotify(_t("Left freeze released: frozen zones cannot overlap."));
                    }
                    this._lshcSaveRightKey(key);
                }
            }
            this._lshcRefreshPins();
        },

        /** Apply the freezes after a change: freeze the zones, or give the widths back to Odoo when nothing is frozen */
        _lshcRefreshPins: function () {
            if (this._lshcHasPin()) {
                this._lshcFreezeColumnListView();
            } else {
                this._lshcRemoveOldStyle();
                if (this._lshcClearWidths) {
                    // sticky is off: forget the remembered widths, back to the Odoo widths
                    this._lshcClearWidths();
                    this._lshcResetOdooWidths();
                }
            }
            this._lshcMarkPinButtons();
        },

        /** Freeze the columns of this list: sticky header + the left zone (0..left) + the right zone (right..end). */
        _lshcFreezeColumnListView: function () {
            var self = this;
            var $wrapper = this._lshcGetWrapper();
            if (!$wrapper.length) {
                return;
            }
            this._lshcRemoveOldStyle();

            // Scope every rule to THIS list only
            $wrapper.attr('data-lshc-id', this.lshcUid);
            var isEmbedded = !!this.$el.closest('.o_field_widget, .o_field_x2many').length;
            // `.o_content` for list views / x2many in forms, `.modal-body` for lists in dialogs
            var scope = ':is(.o_content, .modal-body) .table-responsive[data-lshc-id="' + this.lshcUid + '"]';

            var headBg = opaqueBackground($wrapper.find('thead th')[0]);
            var baseBg = opaqueBackground($wrapper[0]);
            var $rows = $wrapper.find('tbody tr.o_data_row');
            var oddBg = $rows.length ? window.getComputedStyle($rows[0]).backgroundColor : 'transparent';
            var evenBg = $rows.length > 1 ? window.getComputedStyle($rows[1]).backgroundColor : 'transparent';
            var tint = function (color) {
                return 'background-color: ' + baseBg + '; background-image: linear-gradient(' + color + ', ' + color + ');';
            };

            var preStyles = (isEmbedded ? '' : scope + ' { overflow: visible; }') + '\n' +
                scope + ' thead, ' + scope + ' thead th { position: sticky !important; top: 0; background-color: ' + headBg + '; z-index: 2; }\n' +
                scope + ' .o_data_row { position: relative; }';
            this._lshcAppendStyle(preStyles);

            var $headRow = $wrapper.find('table thead tr').first();
            var heads = Array.prototype.slice.call($headRow.find('th'));
            var leftIndex = this._lshcGetColumnIndex();
            var rightIndex = this._lshcRightIndex($headRow);
            var leftColumns = leftIndex === null ? [] : heads.slice(0, leftIndex + 1);
            var rightColumns = rightIndex === null ? [] : heads.slice(rightIndex);
            if (!leftColumns.length && !rightColumns.length) {
                return;
            }

            // One pinned column: `side` (left|right) is the sticky offset, `edge` the column on the border of the zone
            var columnCss = function (n, side, offset, edge) {
                var sign = side === 'left' ? 1 : -1;
                var shadow = edge ? ' box-shadow: ' + (-sign) + 'px 0 0 #dee2e6 inset, ' + (6 * sign) + 'px 0 6px -4px rgba(0, 0, 0, 0.28);' : '';
                var cells = scope + ' table thead tr th:nth-child(' + n + '), ' +
                    scope + ' table tfoot tr td:nth-child(' + n + '), ' +
                    scope + ' table tbody tr.o_data_row td:nth-child(' + n + ')';
                return cells + ' { position: sticky !important; ' + side + ': ' + offset + 'px; z-index: 1;' + shadow + ' }\n' +
                    scope + ' table thead tr th:nth-child(' + n + ') { top: 0; z-index: 10; }\n' +
                    // the row being edited keeps its pinned cells above the other rows' pinned cells and the
                    // pinned header: a Many2one dropdown opened in it is a child of that cell
                    scope + ' table tbody tr.o_selected_row td:nth-child(' + n + ') { z-index: 20; }\n' +
                    scope + ' table tbody tr.o_data_row:nth-of-type(odd) td:nth-child(' + n + ') { ' + tint(oddBg) + ' }\n' +
                    scope + ' table tbody tr.o_data_row:nth-of-type(even) td:nth-child(' + n + ') { ' + tint(evenBg) + ' }\n' +
                    scope + ' table tfoot tr td:nth-child(' + n + ') { background-color: ' + baseBg + '; }\n' +
                    scope + ' table tbody tr.o_data_row:hover td:nth-child(' + n + ') { background-image: linear-gradient(rgba(0, 0, 0, .075), rgba(0, 0, 0, .075)); }';
            };

            // offsets = sum of the widths of the pinned columns between this one and the edge (never `offsetLeft`:
            // it is scroll-shifted once the column is sticky)
            var buildCss = function () {
                var acc = 0;
                var left = leftColumns.map(function (th, index) {
                    var css = columnCss(index + 1, 'left', acc, index === leftColumns.length - 1);
                    acc += th.getBoundingClientRect().width;
                    return css;
                }).join('\n');
                acc = 0;
                var right = rightColumns.map(function (th, index) {
                    return {th: th, index: index};
                }).reverse().map(function (item) {
                    var css = columnCss(rightIndex + item.index + 1, 'right', acc, item.index === 0);
                    acc += item.th.getBoundingClientRect().width;
                    return css;
                }).join('\n');
                // narrow screens: no right freeze
                return left + (right ? '\n@media (min-width: ' + RIGHT_MIN_WIDTH + 'px) {\n' + right + '\n}' : '');
            };
            var styleNode = this._lshcAppendStyle(buildCss());

            // Recompute the offsets whenever a pinned column is resized
            if (window.ResizeObserver) {
                this.lshcResizeObserver = new window.ResizeObserver(function () {
                    styleNode.textContent = buildCss();
                });
                leftColumns.concat(rightColumns).forEach(function (th) {
                    self.lshcResizeObserver.observe(th);
                });
            }
        },

        _lshcAppendStyle: function (css) {
            var node = document.createElement('style');
            node.setAttribute('name', MODULE_KEY);
            node.setAttribute('data-owner', this.lshcUid);
            node.textContent = css;
            document.head.appendChild(node);
            return node;
        },
    });

});
