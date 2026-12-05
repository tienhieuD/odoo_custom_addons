# Changelog

## 20.0.1.1.0 (2026-12-05)
- A filtered column shows its lit icon right after the title; the column is widened when needed and gets its width back when the filter is removed (`static/src/js/column_fit.js`).
- Under the pointer the icon is bigger and lit, and its click area is 6px larger on each side, so a near miss no longer sorts the column.
- With `listview_sticky_header_and_column`: a filtered column keeps room for the pin button; dragging a column while another is filtered does not leave the filtered one wide.
- Fixed: the filter icon was blank (Odoo 20 has no Font Awesome); it is now the `filter_alt` symbol.
- No new model, field or migration.
- Tests: the two tours check the icon position, the click area, the restored width and the resize with a pinned column.
- Trade-off: with the sticky module, the title of a filtered right-aligned column is shifted left of its numbers.
