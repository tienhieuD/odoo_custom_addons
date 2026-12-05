# Changelog

## 12.0.1.1.0 (2026-12-05)
- A filtered column shows its lit icon right after the title; the column takes the width it needs and gives it back when the filter is removed (style only: the lists of Odoo 12 size their columns from the content).
- Under the pointer the icon is bigger and lit, and its click area is 6px larger on each side, so a near miss does not sort the column.
- With `listview_sticky_header_and_column`: a filtered column keeps room for the pin button.
- No new model, field or migration.
- Tests: the tour checks the icon position, the click area and the width after the filter is removed.
