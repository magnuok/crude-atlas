# Settings as a menu of its own

## Intent
Settings opened in the same side panel as the tabs (Explore, Companies …), replacing what the user was looking at,
and was mostly developer tooling (file paths, npm commands, build times). The user wants it as a separate menu.

## Decided (with the user)
- A small popover menu at the gear (desktop rail) / ☰ (phone search bar), on top of the map – the side panel stays
  as it is. Contents: theme Paper/Ink · Send feedback · About the data › · Privacy · Terms.
- "About the data" is a dialog: one line per source – name, when it was updated, how far production goes, licence
  and link – grouped as today; no file paths, build times or npm commands. Source credits are shown because the
  licences (CC BY, NLOD, OGL) ask for attribution.
- The refresh buttons and build log (DataAdmin) show in that dialog only when the app runs locally.
- Old links: `?tab=settings` opens the menu, `?tab=data` the dialog.

## Approaches
1. Keep Settings in the side panel, just cleaned up – rejected: still replaces the tab the user was on.
2. **Popover menu + dialog (chosen)** – the menu is two clicks lighter than a page, the data list gets room of its own.
3. Everything in one modal – heavier for a theme switch.
