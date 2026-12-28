# Redesign plan: premium and calm

2026-12-28. Replaces the metro map design, which the owner rejected as childish.

## What was wrong

| Found in the old design                                 | Decision                                                      |
| ------------------------------------------------------- | ------------------------------------------------------------- |
| One metaphor (metro lines, stops, trains) on every page | Removed. Each module gets the layout its content needs        |
| Seven saturated colours on large surfaces               | One primary colour, neutral surfaces, colour only for meaning |
| Headings up to 56 px, coloured banners on every page    | A title of 26 px on the page background                       |
| Radius 20 px and pill buttons everywhere                | 6, 8 and 12 px                                                |
| Drawn house, vault door, baby face icon                 | Removed                                                       |
| Large numbers and tiles that say little                 | Compact figures in one strip, each leading somewhere          |
| Policies as tickets, documents as large tiles           | A table and a list, so many items stay readable               |
| Endless movement                                        | Movement only as an answer to an action                       |
| Demo family drawn as cartoons                           | Calm landscapes and faceless portraits                        |

## Direction

A tool one trusts with a passport and enjoys for photos: warm white paper, charcoal text, deep navy for the main action, emerald for "in order". The interface is quiet, so family photos are the colourful part.

## Each module

| Module              | Idea                                                                                                      |
| ------------------- | --------------------------------------------------------------------------------------------------------- |
| Start page          | Figures in one strip, then what needs attention grouped by urgency, birthdays, photos, cover and activity |
| Family              | Profile cards with photo, age, closest relatives and quick links                                          |
| Family tree         | Organisation chart: horizontal cards, thin lines, highlighted ancestry                                    |
| Photos              | Edge-to-edge grid by month with one large picture, dark viewer with details beside it, album covers       |
| Documents           | Categories at the side, rows with type, people and expiry, preview panel                                  |
| Children            | Key figures of the child, then milestones, charts and records                                             |
| Insurance           | Portfolio figures, cover by kind and person, policies in a table with status                              |
| Settings            | Sections at the side, label and explanation left, control right                                           |
| Logging in          | A statement on navy beside a plain form                                                                   |
| Vehicles (Phase 10) | Not built. It will use the table and figures of Insurance and the timeline of Family                      |

## Steps

1. Tokens, typeface, icons and shared components.
2. Frame and navigation.
3. Every page, in the order above.
4. New demo pictures.
5. Pictures of all pages on computer, tablet, phone and in dark mode; corrections.
6. All tests, rebuild, check of the running app, report.

Backend, API, database and stored data stay as they are.
