---
name: design-system
description: Colours, type, spacing and the list of interface components of Family Vault. Use before building or restyling any page, or when something looks out of place.
---

# Design system

Values are in `apps/frontend/src/css/tokens.css`, other themes in `themes.css` (see the `themes` skill).

- The owner wants a calm, professional product. No metaphors, illustrations, emoji, coloured cards or large headings.
- Look in the component table before writing a new one.
- Colour carries meaning: `--ok`, `--warn`, `--bad`. The accent `--tone` is only for symbols and charts.
- Check new colours for contrast (4.5 to 1 for text) in both themes, then look at the page on a wide and a narrow screen.

Warm white, charcoal and deep navy. The interface is quiet, so photos and important dates stand out. All values are in `apps/frontend/src/css/tokens.css`; use those names and no fixed colours.

## Colour

| Name                      | Light                     | Dark                      | For                           |
| ------------------------- | ------------------------- | ------------------------- | ----------------------------- |
| `--bg`                    | #f8f7f4                   | #101317                   | Page                          |
| `--side`                  | #f2f1ec                   | #14181d                   | Menu                          |
| `--surface`               | #ffffff                   | #181c22                   | Cards, windows                |
| `--subtle`                | #f4f3ef                   | #20252c                   | Hover, labels                 |
| `--border`                | #e4e2db                   | #2a3038                   | Lines                         |
| `--field`                 | #85898f                   | #6b7480                   | Edge of a field               |
| `--text`, `--muted`       | #1d232b, #5c6470          | #e9ebee, #a0a8b3          | Text, details                 |
| `--primary`               | #1c3553                   | #b9cfe8                   | The one main action of a page |
| `--link`                  | #2a5785                   | #9cc0e6                   | Links, focus, chosen things   |
| `--ok`, `--warn`, `--bad` | #1d7355, #8a5a0b, #ae3227 | #6cc7a2, #e0b260, #f0958b | In order, soon, late          |
| `--stage`                 | #14181d                   | #14181d                   | Behind photos and papers      |

- This is Navy, the normal theme. Forest, Ocean, Plum, Clay and Graphite are in `apps/frontend/src/css/themes.css`. They change surfaces, text, lines and actions, never `--ok`, `--warn` and `--bad`. Everyone chooses with the Theme button at the top right, together with light, dark or automatic. The choice stays in that browser.
- Because of the themes, never write a fixed colour in a component.
- Colour has a meaning. Emerald is "in order", amber "within 30 days", red "late". The same three words are always written beside it.
- `--tone` is the accent of a section, set by a `tone-` class. Only for symbols, chart lines and timeline dots, never for surfaces or buttons.
- All text has a contrast of at least 4.5 to 1, field edges at least 3 to 1, in both themes.

## Type

Geist (Open Font License), served by the app. One family, four sizes.

| Use           | Size      | Weight         |
| ------------- | --------- | -------------- |
| Page title    | 1.625rem  | 600            |
| Key figure    | 1.375rem  | 600            |
| Section title | 1rem      | 600            |
| Text          | 0.9375rem | 400, names 500 |
| Label, detail | 0.8125rem | 400, muted     |

Figures use `tabular-nums`, so columns line up.

## Shape and space

- Radius: 0.375rem labels, 0.5rem buttons and fields, 0.75rem cards. Only pictures of people and switches are round.
- Space: steps of 0.25rem. Cards have 1.25rem inside and between them.
- Cards have a line and a barely visible shadow. Only what floats has a real shadow (`--shadow-l`).

## Sizes of screen

| Width       | Menu                                      | Content                                                   |
| ----------- | ----------------------------------------- | --------------------------------------------------------- |
| below 48rem | Bar at the bottom, everything behind Menu | One column. Tables become blocks, drawers come from below |
| 48 to 72rem | Narrow, symbols with names                | One or two columns                                        |
| from 72rem  | 15rem, in groups                          | Up to 80rem. Pages with only a form up to 48rem           |

Anything pressed with a finger is at least 2.75rem high.

## Components

In `apps/frontend/src/js/components/`, one folder each. Check here before building something new.

| Component         | Function                                  | Use                                                                 |
| ----------------- | ----------------------------------------- | ------------------------------------------------------------------- |
| Buttons           | classes `secondary`, `plain`, `danger`    | One main button per page. `plain` for symbols, with an `aria-label` |
| Fields            | `form()`                                  | Labels above, hints below, errors at the field                      |
| Long lists        | `makeSearchable()`                        | Automatic in `form()` from 13 options                               |
| Inline editing    | `inlineEdit()`                            | One short text on a page                                            |
| Page title        | `pageHeader()`                            | On every page. `withSections()` for long pages                      |
| Cards             | `card()`, `linkedCard()`                  | One subject per card                                                |
| Key figures       | `stats()`                                 | Up to five, at the top, leading somewhere                           |
| Table             | class `table`                             | Many things with the same facts. Cells need `data-label` for phones |
| Dates to act on   | `dueList()`, `dueGroups()`                | Expiry, renewal, birthday                                           |
| People            | `personCard()`, `avatar()`                |                                                                     |
| Timeline          | `timeline()`                              | Events in order                                                     |
| Charts            | `lineChart()`, `barList()`                | Values are always written too                                       |
| Documents         | `categoryList()`, `sheet()`               |                                                                     |
| Photos            | gallery styles, `openSlideshow()`         |                                                                     |
| Family tree       | `drawTree()`                              |                                                                     |
| Window            | `confirmAction()`                         | Questions before something hard to undo                             |
| Drawer            | `openDrawer()`                            | Short forms; `wide` for previews                                    |
| Steps             | `wizard()`                                | Forms with more than about eight fields                             |
| Files             | `dropZone()`, `uploadProgress()`          |                                                                     |
| Guide             | `guideButton()`                           | Help for every page, at the top right. Texts in `core/guides.js`    |
| Theme             | `themePicker()`                           | At the top right of every page                                      |
| Vehicles          | `vehicleCard()`, `plate()`                |                                                                     |
| Property          | `propertyCard()`, `cover()`               | `cover()` is a photo, or a symbol without one                       |
| Balance sheet     | `balanceSheet()`                          | Groups of amounts with their share; `wide` for two columns          |
| Pages of things   | `itemParts()`, `editPage()`               | Records, documents and forms of property and finances               |
| Month, year, days | `monthGrid()`, `smallMonth()`, `agenda()` | Entries by day; on phones marks in the grid and a list below        |
| Reminders         | `reminderBell()`                          | The bell at the top right with a number                             |
| About the app     | `notice()`, `closeNotice()`               | Stays until it is over: no connection, new version                  |
| Camera            | `cameraButton()`                          | Beside a file field, only on touch screens. Part of `dropZone()`    |
| Formatted text    | `richText()`, `richTextField()`           | Headings, lists and checklists, and the field to write them         |
| Notes             | `noteList()`                              | Cards as high as their text                                         |
| People to call    | `contactList()`                           | Name, number, and buttons to call, chat and email                   |
| Loan and facts    | `loanCard()`, `factList()`                | Names with values; empty ones are left out                          |
| Linked photos     | `photoLinks()`                            | Photos of the gallery that show something                           |
| Panel at a button | `popover()`                               | What `dropdown()` and `themePicker()` are built on                  |
| Menu of actions   | `dropdown()`                              |                                                                     |
| Tabs              | `tabs()`                                  | Parts of one subject                                                |
| Message           | `toast()`, `toastProblem()`               | Result of an action                                                 |
| Nothing there     | `emptyState()`                            | What belongs here and how to start                                  |
| Loading           | automatic                                 | Grey shapes, only after 0.3 seconds                                 |
| Menu              | `NAV` in `main.js`                        |                                                                     |

## Movement

Movement answers an action, takes at most 0.3 seconds, and never repeats. Charts may take 0.7 seconds when a page opens. All of it is in `animations.css`, and none of it runs for people who ask for less motion.

## Not here

Illustrations, emoji, gradients on surfaces, coloured cards, large headings, and one metaphor for every module.
