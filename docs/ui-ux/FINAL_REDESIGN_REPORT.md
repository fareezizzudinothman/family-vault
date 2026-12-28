# Interface redesign report

2026-12-28 · branch `feature/premium-redesign` · **awaiting the owner's approval**

The metro map is gone. Family Vault is now a calm, professional product: warm white and charcoal, deep navy for the main action, emerald for "in order", and a layout for each module that suits its content. Reasons are in the [plan](REDESIGN_PLAN.md), values and components in the [design system](DESIGN_SYSTEM.md).

In all pictures the metro design is on the left and the new one on the right. They are taken from the running app with made-up people.

**Start page**

![Start page, before and after](screenshots/dashboard-desktop.webp)

## What changed on each page

The percentages are the share of the visible part whose pixels differ clearly from before, on a computer and on a phone. They prove a difference, not quality.

| Page              | What is new                                                                                                                                                       | Computer | Phone |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----- |
| Log in            | A statement on navy beside a plain form. Also for password, invitation and system status pages                                                                    | 93%      | 100%  |
| Start page        | No map. Five key figures that lead to their sections, dates grouped by urgency, everyone's photo, birthdays, recent photos and documents, cover by kind, activity | 93%      | 96%   |
| Family members    | Profile cards with photo, age, closest relatives and links to documents, photos and editing                                                                       | 93%      | 97%   |
| Profile           | Calm header, timeline with years, relatives as small cards, facts at the side                                                                                     | 70%      | 98%   |
| Edit a profile    | List of sections beside the form                                                                                                                                  | 71%      | 97%   |
| Add a person      | Two-column form with labels above                                                                                                                                 | 64%      | 90%   |
| Family tree       | Horizontal cards with photos, thin grey lines, small buttons to hide descendants                                                                                  | 63%      | 99%   |
| Documents         | Categories at the side, rows with type, people, expiry and size, preview panel                                                                                    | 88%      | 99%   |
| Document          | Paper on a dark surface, details and versions beside it                                                                                                           | 56%      | 98%   |
| Edit a document   | Two-column form, people in columns                                                                                                                                | 64%      | 89%   |
| Add documents     | Quiet drop area, two columns                                                                                                                                      | 64%      | 89%   |
| Photos and videos | Large pictures by month, edge to edge; captions on pointing                                                                                                       | 99%      | 99%   |
| Photo             | Dark viewer with details beside it; the caption can be changed in place                                                                                           | 99%      | 98%   |
| Edit a photo      | Two-column form                                                                                                                                                   | 72%      | 99%   |
| Add photos        | Drop area and progress                                                                                                                                            | 75%      | 88%   |
| Albums            | Wide covers with title and count                                                                                                                                  | 99%      | 99%   |
| Album             | As Photos and videos                                                                                                                                              | 99%      | 98%   |
| Children          | Profile cards, adding someone at the side                                                                                                                         | 95%      | 100%  |
| Child: overview   | Key figures, important dates, milestones with photos, birth details                                                                                               | 73%      | 100%  |
| Child: growth     | Charts with one restrained colour, measurements beside them                                                                                                       | 67%      | 100%  |
| Child: health     | Records in two columns with small edit buttons                                                                                                                    | 89%      | 100%  |
| Child: school     | As health                                                                                                                                                         | 99%      | 100%  |
| Insurance         | Four figures, policies in a table with status, cover by kind and by person                                                                                        | 73%      | 97%   |
| Policy            | Cover, premium, next date, payments and claims as figures; records and details below                                                                              | 78%      | 97%   |
| Add a policy      | Four steps with a thin progress line                                                                                                                              | 84%      | 90%   |
| Accounts          | List with roles, invitations at the side                                                                                                                          | 89%      | 98%   |
| Account           | Permissions and actions                                                                                                                                           | 76%      | 98%   |
| Activity          | Days with a fine timeline                                                                                                                                         | 64%      | 98%   |
| Settings          | Sections at the side, explanation left and control right                                                                                                          | 70%      | 98%   |
| My account        | Password, devices and two-step login                                                                                                                              | 72%      | 97%   |

## Removed

Route map, station signs, train menu, coloured circles, vault door, safe deposit boxes, tickets, the drawn house, the baby face symbol, solid coloured banners, large headings, pill buttons and all movement that repeats.

## Forms and actions

| Asked for                                         | Where                                                                            |
| ------------------------------------------------- | -------------------------------------------------------------------------------- |
| Window for confirmations                          | Everything hard to undo                                                          |
| Side drawer                                       | Relatives, events, child and insurance records; document preview                 |
| Steps                                             | Adding a policy                                                                  |
| Inline editing                                    | Caption of a photo                                                               |
| Drag and drop                                     | Documents, versions, photos                                                      |
| Searchable lists                                  | Automatically from 13 options: time zone, currency, and people in large families |
| Date fields, messages at the field, short notices | Everywhere                                                                       |

Profiles and documents are still edited on a page of their own, because their forms are too long for a drawer. Date fields use the picker of the browser.

## Vehicles

Phase 10 has not started, so there is no page to redesign. The table, figures, dates and timeline it needs exist.

## Demo pictures

The cartoon faces and scenes of the demo family were part of the childish look. New demo families get calm landscapes and portraits as outlines. A demo family that was created earlier keeps its pictures.

## Technical notes

- No backend file, API, database patch or stored data was changed. No new packages. The typeface Geist (Open Font License) is served by the app.
- New components: `empty-state`, `searchable-select`, `inline-edit`, `due-list`. `vault` became `documents`; `route-map` and `house-scene` were deleted.
- All text has a contrast of at least 5 to 1 in light and dark mode, calculated from the colour values.

## Checks

- 434 server and unit tests and 32 browser tests (computer and phone) pass. Five tests went away together with the drawn house they tested. Browser tests were changed where wording or layout changed, and now also cover the preview, the searchable list, inline editing and the key figures.
- 30 pages were photographed in four versions: computer, tablet, phone and dark mode, plus windows, drawers and menus. No page had an error or was wider than the screen.
- Not tested: Safari, Firefox and real phones. The tests use Chromium.

## Tablet and dark mode

![Tablet](screenshots/after-tablet.webp)

![Dark mode](screenshots/after-dark.webp)

## Before and after: computer

**Log in**

![Log in, before and after](screenshots/login-desktop.webp)

**Family members**

![Family members, before and after](screenshots/family-desktop.webp)

**Profile**

![Profile, before and after](screenshots/profile-desktop.webp)

**Edit a profile**

![Edit a profile, before and after](screenshots/profile-edit-desktop.webp)

**Add a person**

![Add a person, before and after](screenshots/person-new-desktop.webp)

**Family tree**

![Family tree, before and after](screenshots/tree-desktop.webp)

**Documents**

![Documents, before and after](screenshots/documents-desktop.webp)

**Document**

![Document, before and after](screenshots/document-desktop.webp)

**Edit a document**

![Edit a document, before and after](screenshots/document-edit-desktop.webp)

**Add documents**

![Add documents, before and after](screenshots/document-new-desktop.webp)

**Photos and videos**

![Photos and videos, before and after](screenshots/photos-desktop.webp)

**Photo**

![Photo, before and after](screenshots/photo-desktop.webp)

**Edit a photo**

![Edit a photo, before and after](screenshots/photo-edit-desktop.webp)

**Add photos**

![Add photos, before and after](screenshots/photo-new-desktop.webp)

**Albums**

![Albums, before and after](screenshots/albums-desktop.webp)

**Album**

![Album, before and after](screenshots/album-desktop.webp)

**Children**

![Children, before and after](screenshots/children-desktop.webp)

**Child: overview**

![Child: overview, before and after](screenshots/child-desktop.webp)

**Child: growth**

![Child: growth, before and after](screenshots/child-growth-desktop.webp)

**Child: health**

![Child: health, before and after](screenshots/child-health-desktop.webp)

**Child: school**

![Child: school, before and after](screenshots/child-school-desktop.webp)

**Insurance**

![Insurance, before and after](screenshots/insurance-desktop.webp)

**Policy**

![Policy, before and after](screenshots/policy-desktop.webp)

**Add a policy**

![Add a policy, before and after](screenshots/policy-new-desktop.webp)

**Accounts**

![Accounts, before and after](screenshots/accounts-desktop.webp)

**Account**

![Account, before and after](screenshots/account-desktop.webp)

**Activity**

![Activity, before and after](screenshots/activity-desktop.webp)

**Settings**

![Settings, before and after](screenshots/settings-desktop.webp)

**My account**

![My account, before and after](screenshots/my-account-desktop.webp)

## Before and after: phone

**Start page**

![Start page, before and after](screenshots/dashboard-mobile.webp)

**Log in**

![Log in, before and after](screenshots/login-mobile.webp)

**Family members**

![Family members, before and after](screenshots/family-mobile.webp)

**Profile**

![Profile, before and after](screenshots/profile-mobile.webp)

**Family tree**

![Family tree, before and after](screenshots/tree-mobile.webp)

**Documents**

![Documents, before and after](screenshots/documents-mobile.webp)

**Document**

![Document, before and after](screenshots/document-mobile.webp)

**Photos and videos**

![Photos and videos, before and after](screenshots/photos-mobile.webp)

**Photo**

![Photo, before and after](screenshots/photo-mobile.webp)

**Albums**

![Albums, before and after](screenshots/albums-mobile.webp)

**Children**

![Children, before and after](screenshots/children-mobile.webp)

**Child: overview**

![Child: overview, before and after](screenshots/child-mobile.webp)

**Insurance**

![Insurance, before and after](screenshots/insurance-mobile.webp)

**Policy**

![Policy, before and after](screenshots/policy-mobile.webp)

**Add a policy**

![Add a policy, before and after](screenshots/policy-new-mobile.webp)

**Settings**

![Settings, before and after](screenshots/settings-mobile.webp)

**Activity**

![Activity, before and after](screenshots/activity-mobile.webp)
