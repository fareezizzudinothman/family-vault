---
name: rich-text
description: Show or edit text with headings, lists, checklists, bold words and links in Family Vault. Use when another page needs formatted text, when a mark is shown wrongly, or when adding a format.
---

# Rich text

Code: `apps/frontend/src/js/components/rich-text/`. `parse.js` only works with text and is tested alone; `rich-text.js` draws it.

- `richText(text, { onTask })` shows it. With `onTask(line, done)` tasks can be ticked: save `setTask(text, line, done)`.
- `richTextField(textarea)` adds the buttons and the preview. Call it before the form is divided into steps.
- `plainText(text)` for searches and short previews.
- **Safety:** elements are built with `el()`, and text is only ever text. Never store or insert HTML. Links must begin with `http://` or `https://`.
- A new format needs a pattern in `parse.js`, a line in `draw`, a button in `TOOLS`, and tests. Patterns must stay fast with long texts: there is a test for that.

Tests: `npm test -- rich-text`.
