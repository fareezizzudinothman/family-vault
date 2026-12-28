# Interface redesign report

2026-12-28 · branch `feature/ui-redesign` · **awaiting the owner's approval**

The whole application now looks like a metro map of the family. Every section is a line with its own colour. The menu is a route, a train travels to the page you open, and every page starts with a coloured station sign.

In all pictures the old design is on the left and the new one on the right. All people in them are made up.

**Start page**

![Start page, before and after](screenshots/dashboard-desktop.webp)

## Checklist

"Changed" is the share of the visible part of the page whose pixels differ clearly from the old version, on a computer and on a phone. It proves a difference, not quality.

| Done | Page              | What is new                                                                                                                                           | Computer | Phone |
| ---- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----- |
| [x]  | Log in            | Full-height picture of the house with all lines arriving at it, form beside it. Also used for the password, invitation and system status pages.       | 97%      | 48%   |
| [x]  | Start page        | Route map of all sections with moving trains and live counts, departure board for what is due, birthday portraits, photo mosaic, cover bars.          | 94%      | 100%  |
| [x]  | Family members    | A wall of large portraits instead of a list.                                                                                                          | 93%      | 99%   |
| [x]  | Profile           | Portrait sign, life as a line with years, relatives as portraits, facts beside it. Events and relatives are added in a drawer.                        | 79%      | 96%   |
| [x]  | Edit a profile    | Route beside the page that jumps to each part, fields in two columns.                                                                                 | 77%      | 98%   |
| [x]  | Add a person      | New sign and form.                                                                                                                                    | 67%      | 91%   |
| [x]  | Family tree       | Coloured lines per couple, larger portraits, lines that draw themselves, dragging, and pointing at someone lights up their ancestors and descendants. | 70%      | 99%   |
| [x]  | Documents         | Vault door that unlocks, safe deposit boxes per category, papers with file type and expiry.                                                           | 88%      | 100%  |
| [x]  | Document          | The paper on a dark desk, details and versions beside it.                                                                                             | 71%      | 100%  |
| [x]  | Edit a document   | New sign and form.                                                                                                                                    | 68%      | 91%   |
| [x]  | Add documents     | Vault sign, drop zone, two columns.                                                                                                                   | 70%      | 91%   |
| [x]  | Photos and videos | Large pictures, now and then a double one, captions on pointing, months as stops.                                                                     | 98%      | 99%   |
| [x]  | Photo             | Dark stage, previous and next, film strip, arrow keys. The pressed photo grows into place.                                                            | 86%      | 99%   |
| [x]  | Edit a photo      | New sign and form.                                                                                                                                    | 75%      | 98%   |
| [x]  | Add photos        | Drop zone and progress.                                                                                                                               | 79%      | 91%   |
| [x]  | Albums            | Piles of pictures that fan out.                                                                                                                       | 99%      | 100%  |
| [x]  | Album             | As Photos and videos.                                                                                                                                 | 96%      | 100%  |
| [x]  | Children          | Portrait cards.                                                                                                                                       | 95%      | 100%  |
| [x]  | Child: overview   | Milestones as a journey with photos, tabs as stops on a line.                                                                                         | 81%      | 96%   |
| [x]  | Child: growth     | Charts wide, measurements beside them.                                                                                                                | 79%      | 96%   |
| [x]  | Child: health     | Records in two columns.                                                                                                                               | 87%      | 96%   |
| [x]  | Child: school     | Records in two columns.                                                                                                                               | 93%      | 96%   |
| [x]  | Insurance         | Totals on night blue, policies as tickets with a perforated edge.                                                                                     | 77%      | 100%  |
| [x]  | Policy            | Claims and payments first, facts beside them.                                                                                                         | 85%      | 99%   |
| [x]  | Add a policy      | Wizard drawn as a journey of four stops.                                                                                                              | 80%      | 91%   |
| [x]  | Accounts          | People with avatars and role labels, invitations beside them.                                                                                         | 88%      | 99%   |
| [x]  | Account           | Permissions wide, actions beside them.                                                                                                                | 83%      | 99%   |
| [x]  | Activity          | One line per day with the time at each stop.                                                                                                          | 70%      | 99%   |
| [x]  | Settings          | Route beside the page, switches for modules, two columns.                                                                                             | 74%      | 99%   |
| [x]  | My account        | Password and devices, two-step login beside them.                                                                                                     | 80%      | 98%   |

The log in page changed less on phones because the house was already there.

## Requirements

| Asked for                                               | How it was done                                                                              |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Premium, modern, engaging                               | New colours, new typeface (Barlow), night blue surfaces, one idea carried through every page |
| Dashboard, sidebar, navigation, headers, cards, layouts | All replaced. Wide pages use two columns instead of one narrow one                           |
| Animated route map                                      | The start page map, the menu route with its train, tabs, timelines and wizard steps          |
| Engaging family tree                                    | Coloured lines per couple, photos, drawing lines, dragging, highlighted ancestry             |
| Modern profiles with timelines                          | Portrait sign, years beside the line, relatives as portraits                                 |
| Modals, drawers, wizards                                | New look for all three. Relatives and events moved into drawers                              |
| Digital vault                                           | Vault door, safe deposit boxes, papers on a dark desk                                        |
| Interactive photos                                      | Stage, film strip, arrow keys, photo that grows into place, slideshow with progress line     |
| Consistent modules                                      | One sign, one set of cards and one colour system                                             |
| Meaningful animation                                    | Movement shows where something comes from. None for people who ask for less motion           |
| Desktop, tablet, mobile                                 | Three layouts of the menu; every page checked in all three                                   |

**Vehicles** are Phase 10 and do not exist yet, so there was nothing to redesign. The parts they need are ready, and their page will follow this design.

## Technical notes

- Only `frontend/` changed, plus tests, documentation, a screenshot script and one line in the `Dockerfile`: the build now stops when the image library is incomplete, which happened once during this work. No backend file, database patch or stored data was touched.
- New components: `page-header`, `route-map`, `person-card`, `vault`, `gate`. New style sheets for `gallery` and `family-tree`.
- No new packages. The map, the vault door and the trains are drawn with SVG.
- On the documents page, the category menu became the safe deposit boxes. Module settings became switches.
- How to use it for new pages: [look and feel](../modules/look-and-feel.md).

## Checks

- 439 server and unit tests and 32 browser tests (computer and phone) pass. Tests were changed where the interface works differently, and new checks cover the map, the highlighted family line, the safe deposit boxes and going from photo to photo.
- 30 pages were photographed in four versions: computer, tablet, phone and dark mode. No page had an error or was wider than the screen.
- Not tested: Safari and Firefox, and real phones. The browser tests use Chromium.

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

**Family tree**

![Family tree, before and after](screenshots/tree-desktop.webp)

**Documents**

![Documents, before and after](screenshots/documents-desktop.webp)

**Document**

![Document, before and after](screenshots/document-desktop.webp)

**Photos and videos**

![Photos and videos, before and after](screenshots/photos-desktop.webp)

**Photo**

![Photo, before and after](screenshots/photo-desktop.webp)

**Albums**

![Albums, before and after](screenshots/albums-desktop.webp)

**Children**

![Children, before and after](screenshots/children-desktop.webp)

**Child: overview**

![Child: overview, before and after](screenshots/child-desktop.webp)

**Insurance**

![Insurance, before and after](screenshots/insurance-desktop.webp)

**Policy**

![Policy, before and after](screenshots/policy-desktop.webp)

**Add a policy**

![Add a policy, before and after](screenshots/policy-new-desktop.webp)

**Settings**

![Settings, before and after](screenshots/settings-desktop.webp)

**Activity**

![Activity, before and after](screenshots/activity-desktop.webp)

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

## Other pages

**Edit a profile**

![Edit a profile, before and after](screenshots/profile-edit-desktop.webp)

**Add a person**

![Add a person, before and after](screenshots/person-new-desktop.webp)

**Edit a document**

![Edit a document, before and after](screenshots/document-edit-desktop.webp)

**Add documents**

![Add documents, before and after](screenshots/document-new-desktop.webp)

**Edit a photo**

![Edit a photo, before and after](screenshots/photo-edit-desktop.webp)

**Add photos**

![Add photos, before and after](screenshots/photo-new-desktop.webp)

**Album**

![Album, before and after](screenshots/album-desktop.webp)

**Child: growth**

![Child: growth, before and after](screenshots/child-growth-desktop.webp)

**Child: health**

![Child: health, before and after](screenshots/child-health-desktop.webp)

**Child: school**

![Child: school, before and after](screenshots/child-school-desktop.webp)

**Accounts**

![Accounts, before and after](screenshots/accounts-desktop.webp)

**Account**

![Account, before and after](screenshots/account-desktop.webp)

**My account**

![My account, before and after](screenshots/my-account-desktop.webp)
