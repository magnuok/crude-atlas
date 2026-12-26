# iPhone Duo and iPad

**Sizes.** Safari on an iPhone Duo ([WebKit, Safari 27.1](https://webkit.org/blog/18486/webkit-features-for-safari-27-1/)):
closed 382 px wide (594 × 368 on its side), open 669 upright and 951 × 585 on its side, 385 with two windows. So closed,
upright or shared it has the phone's sheet, open on its side the side panel; an iPad mini held upright (744) has the
sheet, larger iPads the panel. The limit stays at 800 px.

**What was wrong beside the panel.** It was made for a mouse on a large screen: no swiping, buttons 23–32 px high, the
rail under the camera, and next to an open panel a search box of a few letters and a timeline without its slider.

**What.**

* The panel is swiped back and forward like the sheet, a full page too.
* `(pointer: coarse)`: buttons are 44 px high as on phones, and the panel's edge is 16 px wide to get hold of.
* Less than 560 px of map beside the panel (`isNarrowMap`, `.map-narrow`): what lies on the map is laid out as on a
  phone, and the open list of layers has the map for itself. On an iPad held upright the panel is 360 px instead of 400.
* Safe areas at all four sides, each on its own (`--safe-t/r/b/l`, `lib/safeArea.ts`): they differ on an iPhone Duo.
* Opened, closed or turned past 800 px, the other layout goes on with what was open: panel or sheet, layers, More (the
  gear's menu). What was in the middle of the map in view stays there (`panForCover`).
* A low screen: the rail is compact, and over half a sheet the legend and map buttons make way.

**Not.** Nothing about the fold itself: Safari has its viewport segments and device posture only behind a developer
flag, and nothing here has to stay clear of the middle.
