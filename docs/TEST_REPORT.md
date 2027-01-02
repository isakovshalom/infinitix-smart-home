## 0.81.1

**Verified:** Python 418 and JS 186 passed (2 known environment failures deselected). Apart from the removed files and the version number the code is the one of 0.81.0. A new test refuses any file in the package that is not of a kind it needs.

**Not verified:** the same as for 0.81.0.

## 0.81.0

**Verified:** Python 417 and JS 186 passed (2 known environment failures deselected). In Chrome 158 at phone (touch), phone on its side and computer size, on a real Home Assistant with the stand-in camera server: live, holding the picture, ten seconds back, events, pause, dragging, zoom, previous event, another day, speed, the windows for day and saving, back to live, another camera; opened from the wall (live and past), a card, the events and a message; a day on which only events were recorded; a person without recordings. The picture stayed in the same place throughout. No errors in the browser.

**Not verified:** a real phone, iPhone, the INFINITIX Pro app, real cameras, the sound of a real recording, saving from the new window on a real phone.

## 0.80.0

**Verified:** Python 417 and JS 185 passed (2 known environment failures deselected). The whole move, the way back, a failure in each of five places, a power cut in the middle with Frigate starting by itself, and a disk that is gone were run against a stand-in for the system that refuses what the source of Supervisor refuses. The requests were sent with the real client of Home Assistant 2026.2 and 2026.12.3 to a stand-in server. The addresses and fields were compared with the source of Supervisor 2026.10.2, 2026.11.0 and 2026.12.5. The screens were seen in Chrome 158 at phone and computer size with prepared answers.

**Not verified:** a real Home Assistant OS, a real second disk, NTFS, a real Frigate being stopped and started, large amounts of recordings.

## 0.79.0

**Verified:** Python 407 and JS 185 passed (2 known environment failures deselected). In Chrome 158 at phone (touch) and computer size, on a real Home Assistant with the stand-in camera server: drawing, moving, adding and deleting corners, crossing lines, saving, keyboard, leaving without saving, choosing areas for one camera in the alerts and in a scenario, deleting. What INFINITIX sends was written, read and deleted by Frigate 0.18.4's own functions, taken from its source. Alerts: somebody who passes outside the area is not reported, and is reported once when entering it.

**Not verified:** a real Frigate server that is running, a real camera and real people, a real phone, iPhone, the INFINITIX Pro app.

## 0.78.2

**Verified:** Python 400 and JS 184 passed (2 known environment failures deselected). The fault was reproduced in Chrome 158 on a real Home Assistant (throw-away sandbox) with one browser profile kept through the updates: after 0.78.0 to 0.78.1, 108 of 109 files came from the browser's memory and the old camera view stayed. After the update to 0.78.2 none did, and the new view was there.

**Not verified:** a real phone, iPhone, the INFINITIX Pro app. A dashboard that stays open during an update shows the new version only after it is closed and opened.

## 0.78.1

**Verified:** Python 398 and JS 184 passed (2 known environment failures deselected). In Chrome 158 with a simulated phone on its side (844 x 390): one picture and a recording take exactly the whole screen, four and eight fill it; the timeline at the bottom, zooming, opening a camera, back. The fault after a turn without a touch was reproduced; the first touch now brings the real full screen.

**Not verified:** the turn without any touch. Chrome allows a page to fill the screen in that moment only when a real phone reports the turn, which a simulation cannot; its answer there ("not granted" instead of "permissions check failed") is the sign that this is the right moment. Also not verified: iPhone (it has no real full screen for pages), the INFINITIX Pro app.

## 0.78.0

**Verified:** Python 398 and JS 184 passed (2 known environment failures deselected). In Chrome 158 with a simulated phone that is turned: one, four and eight pictures, the arrow, tapping the timeline, zooming, opening a camera and a recording, hiding the line, closing, leaving the page; the same without the full-screen function of the browser; a desktop with eight pictures. Nothing lies outside the window; no errors in the console.

**Not verified:** turning a real phone (the browser decides whether the bars of the phone disappear), holding the phone on its side by the arrow, iPhone, the INFINITIX Pro app, a phone with four recordings at once.

## 0.77.1

**Verified:** Python 398 and JS 183 passed (2 known environment failures deselected). In Chrome 158 with simulated touch at phone width, in the recordings, under the live wall and under one live camera: two fingers flat, slanted, one beside the line (either one first), both outside the thin line; two quick taps; plus down to 30 seconds; dragging by seconds; no labels over each other; the wheel on a desktop. The first two faults were reproduced before they were fixed.

**Not verified:** real fingers on a real phone, iPhone, the INFINITIX Pro app, a real camera.

## 0.77.0

**Verified:** Python 398 and JS 181 passed (2 known environment failures deselected). In Chrome 158 on a real Home Assistant 2026.12.3 (throw-away sandbox) with the stand-in camera server: building, checking against the last day, saving, editing and deleting a scenario, and one that really ran by itself when the stand-in server reported a car; desktop and phone width; no errors in the console. The tests cover once for every visit, the pause, eight seconds for a face, hours and darkness, days, switching off again while somebody is still there, a gate that stays shut, names that change, and who sees what.

**Not verified:** a real camera and real people, how fast a light comes on after somebody is recognised, scenarios with groups started by a camera, Russian on screen. After a restart of the system in the middle, a light that waits to go off stays on.

## 0.76.0

**Verified:** Python 390 and JS 180 passed (2 known environment failures deselected). In Chrome 158 on a real Home Assistant 2026.12.3 (throw-away sandbox) with the stand-in camera server and drawn faces: adding a person from a seen face and a file, sorting, moving, renaming, correcting an event, deleting, testing a picture, choosing people for alerts; desktop and phone width; no errors in the console. The tests cover who may get in, cameras a person may not see, names and files that try to leave their folder, and signing in again in the middle of an upload. The addresses and answers follow the source of Frigate 0.18.4.

**Not verified:** a real Frigate, real faces and how well they are recognised, the limits for blur and size on real pictures (they are an estimate), taking a picture with a real phone, HEIC pictures, iPhone and the INFINITIX Pro app, Russian on screen.

## 0.75.0

**Verified:** Python 383 and JS 178 passed (2 known environment failures deselected). In Chrome 158 on a real Home Assistant 2026.12.3 (throw-away sandbox) with the stand-in camera server and eight cameras: the disk, the cameras, the answer that follows the sliders, the calculator, the steps for a network drive; desktop and phone width; no errors in the console. The tests cover a disk that fills up, with and without recycling, a network drive that disappears, a camera that flickers between offline and online the way the documentation of Frigate describes it, and who may see it. The steps for a network drive follow the guide of Frigate.

**Not verified:** a real disk and real measurements, a real network drive, a camera that really stops recording, how close the estimate for movement and objects is to what is used in the end, iPhone and the INFINITIX Pro app, alerts on a real phone, Russian on screen.

## 0.74.0

**Verified:** Python 381 and JS 177 passed (2 known environment failures deselected). In Chrome 158 on a real Home Assistant 2026.12.3 (throw-away sandbox) with the stand-in camera server: an event and a clip were locked, the same event was not locked twice, both were listed, played, kept playing through a redraw, downloaded and deleted after a question; the dots, the number, the filter and "mark all"; desktop and phone width; no errors in the console. The tests cover people without the permission, a camera that was taken away, a file that is not ready, a path that is not an export, a file deleted in Frigate, and watching per person. That exports are not deleted by Frigate's clean-up, and that the video of a retained event is, was read in the source of Frigate 0.18.4.

**Not verified:** a real Frigate server making the file, how long that takes, a full disk, iPhone and the INFINITIX Pro app, camera alerts on a real phone (from 0.72.0, the owner has not tested them yet), Russian on screen.

## 0.73.0

**Verified:** Python 378 and JS 177 passed (2 known environment failures deselected). In Chrome 158 on a real Home Assistant 2026.12.3 (throw-away sandbox) with the stand-in camera server and 33 demo devices: the timeline in the recordings screen and under the live wall, by tap, drag, wheel, keyboard and two-finger touch, from a day to half a minute; dragging 100 points at one minute moved the time by about 8 seconds and the picture with it; recordings under the wall began in under a second instead of five; lighting and shading pages were ordered by arrows and by dragging, resized, renamed, hidden, shown without headings, and kept this after a device changed; the page of systems; the cameras of the security page; desktop and phone width; no errors in the console.

**Not verified:** two fingers on a real phone, iPhone and the INFINITIX Pro app, a real Frigate server, dragging cards by touch (not built: the arrows are there for it), Russian on screen.

## 0.72.0

**Verified:** Python 377 and JS 176 passed (2 known environment failures deselected). In Chrome 158 on a real Home Assistant 2026.12.3 (throw-away sandbox) with the stand-in camera server and its real Mobile App integration: a registered stand-in phone received an unknown person, a known person and a car, each with text, picture address and link; opening that link, with the app closed and open, played the recording; a fresh event showed its picture and the recording started by itself; the bell listed the three and opened one; the camera card was added, widened and moved; the security page; desktop and phone width; no errors in the console. The tests cover parked cars, events from before a break, late names, the pause per camera, people without permission and a picture address after permission was taken away. In the source of the Android app, a relative picture address is loaded from the home with the sign-in of the phone.

**Not verified:** a real phone (how the alert looks, the picture, the tap), iPhone, a real Frigate server, a camera that is really disconnected, how often faces are recognised within eight seconds, Russian on screen. The owner reported that 0.71.0 works on his system.

## 0.71.0

**Verified:** Python 370 and JS 175 passed (2 known environment failures deselected). In Chrome 158 on a real Home Assistant 2026.12.3 (throw-away sandbox) with the stand-in camera server, eight cameras and generated video: dragging moved the previews of all cameras together; after letting go four recordings played at the same moment; pause, ten seconds on, previous event, keyboard, the day before, the newest minute, back to live with all eight live again, opening one camera at that moment; at desktop and phone width, without errors in the console. The addresses and answers for previews follow the source of Frigate 0.18.4. The tests cover who may see previews and that a preview address stops when a camera is taken away.

**Not verified:** a real Frigate server with real previews and recordings, how well four real recordings play together on real hardware, H.265, iPhone and Safari, the INFINITIX Pro app, Russian on screen.

## 0.70.0

**Verified:** Python 368 and JS 173 passed (2 known environment failures deselected). On a real Home Assistant 2026.12.3 (throw-away sandbox) with the stand-in camera server, whose delete and disk answers follow the source of Frigate 0.18.4: recycling was switched on in Chrome with 4.9 GB free and a threshold of 12 GB, and within five minutes the background check by itself deleted 8.2 GB of the oldest recordings and stopped at 13.1 GB free. The tests cover a kept event in the middle, recordings that overlap, the newest hours, a disk filled by something else, an old measurement that must not delete twice, and who may change it. Scenarios: demo gate and garage were not ticked by "Good morning", could be closed but not opened, and the technician's confirmation worked and was taken back. The run-time block for scenarios of earlier versions was tested in unit tests.

**Not verified:** deleting on a real Frigate server, a real disk that fills up, how fast a real server deletes, a real gate, the list of affected scenarios with a real old scenario on screen (shown with made-up content), Russian on screen. The owner reported that 0.69.0 works on his system with two real cameras: live pictures, events, faces and recordings.

## 0.69.0

**Verified:** Python 338 and JS 172 passed (2 known environment failures deselected). In Chrome 158 on a real Home Assistant 2026.12.3 (throw-away sandbox) with the stand-in camera server and generated H.264 video, as HLS and as MP4: playing, dragging the timeline, ten seconds on, four times the speed, a click into a time without a recording, an event of the log, the keyboard, an older day from the calendar, a downloaded file, recording settings, the permission group; at desktop and phone width.

**Not verified:** a real Frigate server, a real recording and its exact time against the clock in the picture, the joint between two half hours on real material (it worked with the test video), H.265, iPhone and Safari, the INFINITIX Pro app (also downloading there), recording settings on a real server, Russian on screen.

## 0.68.1

**Verified:** Python 333 and JS 167 passed (2 known environment failures deselected). On a real Home Assistant 2026.12.3 (throw-away sandbox, stand-in camera server): a readable password and settings copy written by 0.68.0 were encrypted at the first start, the connection worked with the encrypted password, a real backup held neither the key nor a readable camera password, and with the key taken away the page asked for the password and connected again.

**Not verified:** Home Assistant OS, where the Supervisor makes the backup (it excludes the same folder according to its source), a real restore on another machine, a real Frigate server.

## 0.68.0

**Verified:** Python 330 and JS 167 passed (2 known environment failures deselected). Against a stand-in server written from the source code of Frigate 0.18.4 (`tests/fake_frigate.py`): sign-in, a wrong password, a user without the admin role, a changed certificate, reconnecting, every command and address as a user without permission, permission taken away while an address is in use, live video, recordings, settings with a copy and back. In Chrome on a real Home Assistant 2026.12.3 (throw-away sandbox) with that stand-in and H.264 test video: connecting, eight cameras live at once, lights in three colours, moving a camera with mouse, touch and keyboard without the videos starting again, one camera, events, a recording, at desktop and phone width.

**Not verified:** a real Frigate server, a real camera, go2rtc itself, H.265 cameras, sound, Safari and iPhone (other video paths are used there), HLS in a browser, the INFINITIX Pro app, 16 real streams on real hardware, face recognition, remote access, Russian on screen.

## 0.67.1

**Verified:** Python 317 and JS 159 passed (2 known environment failures deselected). In Chrome at phone width on a real Home Assistant 2026.12.3 (sandbox) with the real BYD Vehicle integration: not installed, downloaded without a restart, and installed without an account are told apart; the button opens the restart screen or the sign-in of the integration; "Check again" answers.

**Not verified:** a real BYD account and car, the home where the fault was reported, the texts for a connection that is off, needs a new sign-in or fails (unit tests cover only part), Russian on screen.

## 0.67.0

**Verified:** Python 316 and JS 159 passed (2 known environment failures deselected). On a real Home Assistant 2026.12.3 (throw-away sandbox with demo devices) the knob firmware's own C code (`link.c` of 0.4.0, built for a PC) paired and chose devices; set a temperature, heat and off on an air conditioner, and a temperature out of range was held to its limit; volume, next, pause, off and on of a player; read the sources of a TV and changed one; ran a scene. A scene that unlocks a door was not offered, and commands for a scene and a lock that were not chosen did nothing. The reset of the management code was used in Chrome at phone width in Hebrew, up to the knob's confirmation.

**Not verified:** a real knob with 0.4.0, a real air conditioner, amplifier or TV, INFINITIX scenarios from a knob in a running system (unit tests only), a player that only has volume steps (unit tests only), Russian on screen.

## 0.66.0

**Verified:** Python 311 and JS 159 passed (2 known environment failures deselected). On a real Home Assistant 2026.12.3 (throw-away sandbox) a BYD and a Tesla from stand-in integrations, which create entities with the keys of BYD Vehicle and Tesla Fleet, were found, added in Chrome through the five steps and shown on the page and the home tile; the Tesla was shown asleep. In Chrome with demo cars: garage order by arrow and by dragging, opening a car, the swipe (it first went back in the browser's history; fixed), choosing who sees a car. BYD keys were read from the source of hass-byd-vehicle 0.0.122-beta.1, where Israel is in the list of countries. The owner reported that adding his Chery worked with 0.65.0.

**Not verified:** a real BYD or Tesla, the real BYD Vehicle or Tesla integrations, an Israeli BYD or Tesla account, a hybrid BYD on screen, the charging history of a real charge (unit tests only), dragging on a touch screen (arrows are there for it), Russian on screen.

## 0.65.0

**Verified:** Python 304 and JS 152 passed (2 known environment failures deselected). On a real Home Assistant 2026.12.3 (throw-away sandbox) with a stand-in integration that creates entities with the Chery Connect keys: the car was found and added in Chrome through the five steps, a changed value appeared by itself, an unavailable one became "disconnected", a low tire raised the alert on the home tile. The tests cover units, missing and old values, only Chery and Tesla, own entities, trips, one message when charging ends, and what a user without the location permission receives. Screens: `docs/car/INFINITIX_CAR_VISUAL_TEST_REPORT.md`.

**Not verified:** a real car, the real Chery Connect or any Tesla integration, a message on a real phone, trips of a real drive (Chery Connect refreshes every 10 minutes, so times are rough), Russian on screen.

## 0.64.0

**Verified:** Python 294 and JS 144 passed (2 known environment failures deselected). On a real Home Assistant 2026.12.3 (throw-away sandbox with demo devices) the knob firmware's own C code (`link.c`, built for a PC) paired, listed the devices, chose three, dimmed a light, moved a shutter and saw it move; a repeated message and a wrong key were cut off; a gate and a garage door were not offered. The knob's management page ran in Chrome at phone width on top of that connection: finding the system, pairing, choosing, ordering, naming, disconnecting. The approval card was used in Chrome in Hebrew. The tests cover gates and doors by type, name, device and group, commands for unlisted devices, both people having to agree, a knob that leaves in the middle, malformed input, a browser with an Origin header, turning the switch off, and removing a knob.

**Not verified:** a real knob over Wi-Fi against a real home, finding the system over the network from the knob, more than one knob at once, a system that is reachable only over https (not supported by firmware 0.3.0), a home behind a reverse proxy.

## 0.62.2

**Verified:** Python 281 and JS 140 passed (2 known environment failures deselected). Adding a camera also worked on a real Home Assistant 2026.2.3, whose form still has the name. In Chrome against a real Home Assistant 2026.12.3 with four simulated ONVIF cameras found over WS-Discovery: 0.62.1 reproduced both faults (the form opened below the screen; "Schema validation failed at 'name'"); with 0.62.2 "Select" goes to the form, and the camera is added under its Hebrew name in the chosen room. Also checked: empty name, adding through a brand, an already added camera, a wrong password, a camera without H.264. The Hikvision, Reolink, Uniview RTSP and Nx forms are accepted by 2026.12.3 up to the connection itself.

**Not verified:** a real camera; live video.

## 0.62.1

**Verified:** Python 277 passed, 2 known environment failures deselected; JS 137 passed. On a real Home Assistant 2026.12.3 (throw-away sandbox) with a real Mosquitto 2.0.18 broker and five simulated covers (shutter, gate, garage, door, no type): 0.62.0 stored all five and the exact location; after updating to 0.62.1 the broker kept only an empty list; switched on, only the shutter was listed and moved, and the four others did not react to commands; the cover without a type worked only after it was marked; with all five marked, the gate, garage and door still did not react; the switch survived a restart; switched off, `infinitix/covers` was `[]`, `infinitix/site` was gone, nothing was sent for 65 seconds and commands had no effect. The settings panel was used in Chrome at phone width in Hebrew.

**Not verified:** a real wall panel, a real shutter or gate, a broker that goes away while the switch is being turned off (tested only with a simulated broker).

## 0.62.0

**Verified:** Python 262 passed, 2 known environment failures (login page tests, they fail the same way on 0.61.0). New tests run against Home Assistant's own MQTT integration: location, times and weather are published, the panel's own shutters are left out, only listed shutters can be moved, malformed and retained commands are ignored, nothing happens without MQTT, and Home Assistant accepts the entities a panel announces.

**Not verified:** a real home with a real wall panel, a real broker, the Jewish calendar around holidays, more than 24 shutters.

## 0.61.0

**Verified:** Python 253 passed, 2 known environment failures deselected; JS 133 passed. On a real Home Assistant 2026.12.3 (throw-away sandbox, headless Chrome, an empty home) the opening was recorded frame by frame: browser with a light and with a dark system setting shows one logo in one place on white until the home fades in, with no other screen between; with a simulated companion app the message `infinitix/ready` is sent about 0.15-0.25 s after Home Assistant's own `frontend/loaded`.

**Not verified:** a real phone, a real home with many devices, a slow connection (if the dashboard's files arrive late, Home Assistant's own empty page can show briefly), Safari and Firefox. The two fixes for Home Assistant 2026.2 were checked by unit test and on the page markup, not by a full run. In a dark-mode browser the browser's own blank page is dark for an instant before the first paint.

## 0.60.0

**Verified:** Python 252 passed, 2 known environment failures deselected (the backend is unchanged); JS 130 passed, 0 failed. Two tests replace the earlier menu tests: the menu order (and that the old tools tab is gone), and that each of eight panels (permissions, access levels, technician password, push, shopping notifications, voice settings, activity log, shopping lists) appears in exactly one tab, with export / import beside the log and the personal notifications button only in Notifications.

**Not verified:** how any of the tabs look on a phone or in the app (existing cards were moved, nothing was opened in a browser); the Russian wording by a native speaker; that no other screen sends the user to the removed "tools" tab (searched the code: none does).

## 0.59.0

**Verified:** Python 252 passed, 2 known environment failures deselected (the backend is unchanged); JS 130 passed, 0 failed (1 new: the Notifications tab follows Users and permissions, holds the push card, the shopping notifications card and the button to the personal screen, and those no longer appear under Technical tools or Assets and systems).

**Not verified:** how the new tab looks on a phone or in the app (it reuses the existing cards; it was not opened in a browser); the Russian wording by a native speaker.

## 0.58.0

**Verified:** Python 252 passed, 2 known environment failures deselected (the backend is unchanged); JS 129 passed, 0 failed (1 new: the technician menu lists "Users and permissions" between the tools and the settings and marks it as the current page).

**Not verified:** how the new tab looks and behaves on a phone or in the app (it reuses three existing panels and their buttons, but it was not opened in a browser); that the Hebrew, English and Russian note fits the screen.

## 0.57.2

**Verified:** Python 252 passed, 2 known environment failures deselected; JS 128 passed, 0 failed (1 new: no access button shares a name with an action that `app.js` handles earlier, and the router sends every `acc-` action to the technician handler). The cause was found from the owner's screenshot: the screen was drawn correctly, the click was swallowed by an older handler.

**Not verified:** clicking the buttons on a real phone. 0.57.0 shipped with this bug because the unit tests rendered the panel but never routed a click through `app.js`; the new test closes that gap for name clashes only, not for the dialogs themselves (their helpers and strings were checked to exist in code).

## 0.57.1

**Verified:** Python 252 passed, 2 known environment failures deselected; 2 new tests in `tests/test_default_panel.py` (turning it on keeps unrelated system settings, turning it off removes only an INFINITIX value and never someone else's default, read-only users are refused); JS 127 passed. The frontend bundled with the test environment (20261028.5) was read: it chooses the page to open as the user's own profile choice, then the system-wide value, then the browser's stored choice.

**Not verified:** on the owner's computer (the real server's version, and whether his own profile already holds a choice that would win); that the page opened in a browser tab with a previously stored choice follows the system value in every case.

## 0.57.0

**Verified:** Python 250 passed, 2 known environment failures deselected (`test_alarm_flows`, `test_music_assistant_flow_relay_and_admin_only`); 10 new tests in `tests/test_access.py`: the installation form (code too short, codes that differ, no code keeps the old behaviour, only a hash is stored), seeding the code into the store once, sign-in with the code and the 5-attempt lockout (the right code also waits), the hash never reaching the browser, that only a senior technician changes the code, the technician password or the roles, that an administrator set to "regular user" is treated as a member, that a read-only user cannot call any access command. JS 127 passed (5 new in `tests/js/access.test.mjs`: which buttons appear in each state, the technician password panel is locked outside senior mode, strings in Hebrew, English and Russian).

**Not verified:** on a real phone or in the app (the drawer entries, the sign-in dialog, the roles dialog and that every link into the settings is caught were checked in code and unit tests, not clicked); the installation form in a real Home Assistant (checked with the test harness); Russian wording by a native speaker; that an administrator who opens the settings address directly is NOT stopped (by design, the limit is stated in the screen and the changelog).

## 0.56.4

**Verified:** Python tests for the page transform (15 in test_login_brand.py); the replacement script run in headless Chrome against a stand-in of the error screen that redraws every second like the real one: Hebrew and English text, the countdown kept running, the page direction set to right-to-left on a Hebrew phone.

**Not verified:** the real error screen on the owner's phone (the exact elements of his server's newer frontend were not seen); languages other than Hebrew and English (they only lose the other product's name).

## 0.56.3

**Verified:** Python tests for the page transform (14 in test_login_brand.py); the real sign-in page of the bundled frontend rendered in headless Chrome against a stand-in server, light and dark, at 320, 360, 390, 768 and 1440 px: no horizontal scroll at any width, the picture hidden on short screens (430 px high), the error message state and the filled fields; screenshots checked by eye against the two reference images.

**Not verified:** the owner's real server and phone (his server runs a newer Home Assistant than the bundled frontend, so the page layout may differ); loading and disabled button states and the offline state (the stand-in server cannot show them); other languages than Hebrew and English; people with large system text; the picture is an original drawing and is similar to, not the same as, the reference images (the form is the server's own, restyled, not rebuilt).

## 0.56.2

**Verified:** Python tests for the page transform (13 in test_login_brand.py); the injected script run in headless Chrome on a stand-in page with the notice inside a shadow root: the text became "...INFINITIX PRO ... INFINITIX" and an unrelated alert (wrong password) stayed unchanged.

**Not verified:** the real sign-in page on a phone or in the app (the exact element that holds the notice on the owner's HA 2026.12 was not seen; the script looks at every alert element, in every shadow root).

## 0.56.1 — licenses link in the INFINITIX Pro app

Verified: the licenses file exists in the installed frontend and is served; the link no longer asks for a new window (automated check in `tests/test_login_brand.py`). Python 237 passed (2 known environment failures), JS 122 passed.

Not verified: on a phone. The black page is explained by a link that opens a new window, which the app's web view does not show; this is the likely cause, not something seen. If the page is still black after the update, the next suspect is the plain-text file itself in the app's web view.

## 0.56.0 — INFINITIX loading screen after sign-in

Verified (repository environment: Home Assistant core 2026.2.3, frontend 20261028.5, headless Chrome):
- The main page served by a real Home Assistant instance shows the INFINITIX logo (light and dark) on the loading screen; no "Home Assistant" text and no foundation logo are visible; `?infinitix_original=1` shows the original screen. Start-up scripts were blocked in the browser to look at the loading screen alone.
- Automated (`tests/test_login_brand.py`, 12 passed): the transform keeps the application element and all start-up scripts, gives up on a changed layout, the separate switch, the main switch, the emergency file, and a failure inside the hook all serve the original page.
- JS suite 121 passed; Python suite 237 passed, 2 known environment failures (`test_alarm_flows`, `test_music_assistant_flow_relay_and_admin_only`).

Not verified: the owner's system (core 2026.12.3), a phone, the INFINITIX Pro app, and the Settings switch on screen. Whether the loading screen of the owner's version has the same markup is shown only after the update (the page then stays original and a warning is logged if not).

## 0.55.0 — INFINITIX PRO sign-in page and home-screen manifest

Verified (run in the repository environment: Home Assistant core 2026.2.3 with frontend package 20261028.5, headless Chrome):
- A real Home Assistant instance was started with the integration. `/auth/authorize` served the branded page (title, icons, logo in light and dark, brand colours, no "Home Assistant" text anywhere on the page including the form), `?infinitix_original=1` served the original page.
- Sign-in through the branded page in the browser: correct password (stay signed in on and off) returned an authorization code; a wrong password showed Home Assistant's own error and no code. Phone width and desktop width, Hebrew right-to-left, light and dark were looked at in screenshots.
- The "forgot password" link and language selector remain; the "Help" link points to the owner's site (hidden when the address is empty); a licenses link was added.
- The manifest name and icons change, and switching off restores the original values.
- Fallbacks: a read error, a changed page layout, the switch, and the emergency file each serve the original page (automated tests).
- Automated: `tests/test_login_brand.py` 8 passed, `tests/js/loginbrand.test.mjs` 3 passed; JS suite 121 passed; Python suite 233 passed, 2 known environment failures (`test_alarm_flows`, `test_music_assistant_flow_relay_and_admin_only`).

Not verified:
- The owner's system (Home Assistant Supervised, core 2026.12.3). That version is not available in the test environment, so the page layout of his version is checked only when the update runs on his system (the integration then logs a warning and shows the original page if the layout differs).
- A phone, an installed home-screen shortcut, and the Settings > Design switch on screen (covered by unit tests only).
- Behaviour behind the owner's HTTPS front door and in the INFINITIX Pro app.

## 0.54.0 — "Change home address" button inside the INFINITIX Pro app

**Verified**
- Settings > Design shows a "Change home address" button only inside the INFINITIX Pro shell app (user agent contains "INFINITIXPro"). It opens the app's own address screen (`http://localhost/index.html?change=1` on Android, `capacitor://localhost/index.html?change=1` on iOS). Texts in he/en/ru. 1 new JS test (app detection and the two address-screen URLs); syntax checks pass; full JS suite passes (118); Python: same two known environment failures. The app side (version 0.2.0 of the INFINITIX Pro app) passed its 4 tests and its Android and iOS CI builds.

**Not verified**
- On a real phone: that the button brings the owner back to the address screen (navigation from the home page to the app's own page). Nothing changes outside the app.

## 0.53.4 — no white flash while INFINITIX loads

**Found from the owner's screenshots:** on start a light screen with "…" appeared, then the dark INFINITIX opening screen. Cause: until the configuration arrives INFINITIX drew a light placeholder page.

**Verified**
- While loading, INFINITIX now draws the same dark branded screen as the opening screen (logo and thin bar), so the two blend into one. In the INFINITIX Pro app the native launch screen is released as soon as this screen is up. A headless Chrome render of the dark loading screen looks right; syntax check passes; full JS suite passes (117); Python: same two known environment failures.

**Not verified**
- On the owner's phone. The very first moment, before INFINITIX has started at all, belongs to Home Assistant (its own page) and cannot be changed from INFINITIX; in the Home Assistant app a short light frame there may remain. In the INFINITIX Pro app the native launch screen covers it.

## 0.53.3 — fix: the TV catalog picture could not be saved

**Found from the owner's screenshot:** saving the TV picture showed the red error "scene needs a kind and a style". Cause: the server accepted picture ids of 3 to 12 letters, and the catalog id "tv" has 2 (present since 0.52.1; my earlier note that all ids pass the check was wrong for "tv").

**Verified**
- The server now accepts 2 to 12 lowercase letters. A new test reads the catalog ids from `scenes.js` and checks that every one passes the server check (it fails on the old rule). Python: the image tests pass; JS suite unchanged; the same two known environment failures elsewhere.

**Not verified**
- On the owner's Home Assistant (a restart of Home Assistant is needed because this is a server change).

## 0.53.2 — lets the INFINITIX Pro app release its launch screen

**Verified**
- New `appshell.js`: inside the INFINITIX Pro shell app (user agent contains "INFINITIXPro") the native launch screen is hidden once, as soon as INFINITIX has rendered real content. Anywhere else (browser, Home Assistant app) nothing happens. 2 new JS tests (once only; no plugin or a failing plugin never breaks the page); full JS suite passes; Python: same two known environment failures.

**Not verified**
- On a real phone: that the app's native plugin bridge is available on the INFINITIX page, and so that the screen hides at the right moment. If it is not, the app hides its launch screen by itself after 9 seconds.

## 0.53.1 — 7 more catalog pictures, TV now has an on picture

**Verified**
- 8 off/on pairs added to the INFINITIX catalog (640px JPEG, ~0.9 MB): TV (replaces the earlier off-only picture), Shabbat candles and challah, covered parking, garden path, display cabinet, LED strip, bathroom mirror, guest toilet (19 pictures in total). Names in he/en/ru. The preset ids pass the server's scene-id check (3-12 lowercase letters). JS suite passes (TV test now expects the on picture); Python: same two known environment failures.

**Not verified**
- Not seen on the owner's Home Assistant; the English and Russian picture names were not reviewed by a native speaker.

## 0.53.0 — room filter for the light and switch picture list

**Verified**
- The list in Settings > Design now has room chips with counts, a name search and a picture-status filter, plus a "showing N of M" line. Filtering only hides rows (nothing is saved). 3 new JS tests (chips and counts, initial state, click handling); a headless Chrome render checked that choosing a room hides the other rooms' rows. Full JS suite passes; Python: same two known environment failures.

**Not verified**
- Not seen on the owner's Home Assistant; the Russian and English texts were not reviewed by a native speaker.

## 0.52.5 — chosen card pictures in the Rows layout

**Verified**
- Root cause reproduced in headless Chrome: in the Rows layout the card is a flex row and the chosen picture's box had width 0 (height 150), so the card grew tall and the picture was invisible. With the fix the picture shows at the card's side (168x112; 120x84 in compact cards), light theme, off and on. JS suite passes; Python: same two known environment failures.

**Not verified**
- Not seen on the owner's Home Assistant (owner screenshot of the blank tall card matches the reproduction).

## 0.52.4 — pictures for switch and outlet cards

**Verified**
- Probable cause from the owner's screenshots: the cards on the systems page say "כבוי" (masculine), i.e. they are switch cards, which had no picture support. Now switch and outlet cards show a picture the owner chose (on/off pair follows the state) and are listed in Settings → Design. New JS tests (3) cover switch, outlet, light, no-picture and TV cases; the full JS suite passes; Python: same two known environment failures.

**Not verified**
- Not seen on the owner's Home Assistant. The owner reports the entity is listed among the light cards, which does not fit this explanation, so the cause may still be different.

## 0.52.3 — microphone and bell inside the top bar

**Verified**
- Cause from the owner's screenshots: the bar did not reserve the status-bar space while the two buttons did, so they floated below it over the page. The bar now starts below the status bar and holds the buttons. Rendered in headless Chrome with a simulated 47 px safe area: buttons sit in the bar, the first card is not covered. JS suite passes; Python: same two known environment failures.

**Not verified**
- Not seen on the owner's phone / Home Assistant app (the real safe-area value is unknown); tablet and desktop layouts not rendered.

## 0.52.2 — chosen light pictures show in compact cards and refresh on every page

**Verified**
- Likely cause found by reading the code: the picture was hidden in compact (size S/XS) cards, which is what a system page usually shows; and the live refresh after saving a picture skipped the systems pages. Both fixed. JS suite passes; Python: same two known environment failures.

**Not verified**
- Not confirmed on the owner's Home Assistant (the screenshot of the systems page was not available); if the card on that page is not compact, the cause is something else.

## 0.52.1 — 7 more catalog pictures

**Verified**
- Pictures converted and the code parses; JS suite passes; Python suite: same two known environment failures. Style ids fit the server's validation (same mechanism as 0.52.0).

**Not verified**
- The catalog tab with 12 items was not opened in a browser or on a real Home Assistant.
- TV: the owner sent only the "off" picture, so the card shows it in both states.

## 0.52.0 — INFINITIX photo catalog (5 off/on pairs) in the picture editor

**Verified**
- Server accepts a catalog picture (`scene` kind `preset`) for a `light:<entity>` key (test added). JS suite passes; Python suite: same two known environment failures.
- Rendered a light card with the catalog picture in headless Chrome: on (light theme) shows the lit photo, off (dark theme) the unlit one; no console errors.

**Not verified**
- The new "INFINITIX catalog" tab inside the editor was not opened in a browser or on a real Home Assistant; choosing, saving and the refresh after a state change are untested on a device.
- Pictures are the owner's own images (INFINITIX logo is part of them), resized to 640 px.

## 0.51.2 — light card pictures list finds every light card

**Verified**
- Cause found from the owner's screenshot: the list was empty because it filtered by entity name (`light.`) while cards take their type from the card setting (a switch shown as a light was missed). Now it follows the card type; an explanatory line shows when there are none. JS suite passes; Python: same two known environment failures.

**Not verified**
- Not exercised on the owner's real Home Assistant after the fix.

## 0.51.1 — splash back to the plain screen; light card pictures editable

**Verified**
- Python: `light:<entity>` is accepted as a picture key (test extended). JS suite passes; Python suite: same two known environment failures.
- All changed JS files parse.

**Not verified**
- Not exercised on a real Home Assistant: choosing a catalog picture or an upload for a light, the refresh of a light card after the picture changes, and the reset to the default lamp.
- No browser screenshot of the new "Light card pictures" list in Settings → Design.

## 0.51.0 — new home design, part 2 (CSS only)

**Verified**
- CSS only (glass bottom bar, glowing active tab, glass weather pill, all behind the `home2` switch). Stylesheet parses; JS suite passes; Python suite: same two known environment failures.

**Not verified**
- Not rendered in a browser or on a device (no screenshot of the bottom bar was produced). Needs the owner's screenshot.
- Glass hero quick controls (light/shutter) are still not built.

## 0.50.0 — new home design (design only, with an off switch)

**Verified**
- Only CSS, default pictures and one preference (`home2`, default on) changed; no service call or state logic touched. JS suite passes; Python suite: same two known environment failures.
- Rendered the hero and two room tiles in headless Chrome (light and dark) with the real stylesheet. All new files parse.

**Not verified**
- The real home screen inside Home Assistant on a phone/tablet (the check used the real CSS with sample markup, not the full app).
- The switch in the design page was not exercised in a browser.
- Default pictures are cropped from the owner's reference image (text and icons painted out); rooms other than living room and bedroom keep their previous look. A picture chosen by the user always wins.
- The glass quick controls on the hero, home-status bar restyle and bottom navigation redesign are not part of this version.

## 0.49.0 — picture-led light and shutter cards (design only)

**Verified**
- Only markup/CSS changed; no service call or state logic touched. JS suite passes (109); Python suite same two known environment failures.
- Rendered in headless Chrome: light card on/off in light and dark, shutter card at 65% (light, dark, opening). No console errors.

**Not verified**
- On a real phone/tablet and real covers/lights; animation smoothness on weak devices.
- Pictures are cropped from the owner's reference images (rights are the owner's); size S cards show no picture.
- Home screen redesign, room photos and technician options are not part of this version.

## 0.48.0 — animated A/C (climate) card, light and dark

**Verified**
- JS unit tests (`tests/js/climate.test.mjs`): state-to-model mapping, off/unavailable/unknown, Fahrenheit defaults, range-only entities, animation family from real hvac_action, status keys, snap/step/limits, fan-name mapping, dial geometry round trip, turn-on mode choice, debounce, i18n key parity he/en/ru, markup per state. Full JS suite passes.
- Rendered the card in headless Chrome (light, dark, heat, compact size S, unavailable): layout and colours as designed, no console errors apart from one missing optional resource.
- Python suite: same two known environment failures as before (`test_alarm_flows`, `test_music_assistant_flow_relay_and_admin_only`).

**Not verified**
- On a real A/C through Home Assistant (power on/off goes through `set_hvac_mode` when "off" is a listed mode, otherwise `turn_on`/`turn_off`; not tested on real devices).
- On a real phone or tablet; touch dragging of the dial; animation smoothness on weak devices.
- Reduced-motion and pause-when-off-screen were written but only checked by reading the code.
- The unit pictures are the owner's own images (INFINITIX logo only).
- Technician options (custom background, accent, long press) are not part of this version.

## 0.47.9 — close button of the "lit now" and log sheets at the top right

**Verified (automated):** JS suite 96 passing; syntax of `sheets.js` and `styles.js`.

**Not verified:** the position on a real phone and on a wide screen (the title may sit close to the button there); behaviour when a long log is scrolled (the button scrolls with the content). The picker redesign discussed with the user is not part of this version.

## 0.47.8 — full-screen sheets on a phone start below the microphone

**Verified (automated):** JS suite 96 passing; syntax of `styles.js`.

**Not verified:** the layout on a real phone; the "lit now" sheet was the one in the user's screenshot, any other full-screen sheet was not checked.

## 0.47.7 — real logo in the top bar, microphone and bell in matching colours

**Verified (automated):** JS suite 96 passing; ES-module syntax of `app.js` and `styles.js`; the two logo files used (`brand/infinitix-logo.png`, `-dark.png`) exist in the package.

**Not verified:** how the logo and the two buttons look on a real phone, in each template (light, night, hotel, pro, signature, edge) and in dark mode; the logo height (22 px) on small screens; the fallback text if the image fails to load.

## 0.47.6 — voice playback: fallback and real error reason

**Verified (automated):** JS suite 96 passing; ES-module syntax. Python: same 2 known environment failures as before, nothing new.
- Any failure of the audio element (not only a refused autoplay) now falls back to Web Audio, and the failure reason (error name or media error code) is shown next to the "playback unavailable" note instead of only `tts_playback`.

**Not verified:** that the fallback makes the answer audible on the phone loudspeaker in the Home Assistant Android app. The user's screenshot showed `tts_playback` with the 0.47.5 build; the root cause is still unknown, this build is to expose it.

## 0.47.5 — voice answer on the phone loudspeaker (experimental)

**Verified (automated):** JS suite 96 passing; ES-module syntax; Python option test for `speaker_boost` (default on, can be turned off, present in the public config).
- New voice setting `speaker_boost` (default on): the microphone is requested without echo cancellation and the spoken answer waits up to 600 ms after the microphone closes.

**Not verified:** that this fixes the silent answer on the phone loudspeaker in the Home Assistant app (Android). It is a hypothesis (call-mode audio routing); it works with Bluetooth. Needs a test on the user's phone. Not verified: effect on recording quality or on echo with a loud speaker.

## 0.47.4 — scenario trigger cards, voice assistant on every screen

**Verified (automated):** JS suite 96 passing; ES-module syntax of the changed files.
- The scenario "what should happen" dropdown is replaced by choice cards (bold title + one meaning line); the saved values (`changes`/`equals`/`above`/`below`) are unchanged.
- The microphone button and the bell position no longer depend on the home screen; they are shown on every screen except the setup wizard.

**Not verified:** appearance of the cards and of the microphone on each screen on a real phone/tablet; overlap of the microphone with page content on small screens; end-to-end run of a "any change" scenario with a real wall button.

## 0.47.3 — Scenario "when" step: option names with their meaning

**Requested by the owner:** the options "becomes / above / below" were still unclear; wants the meaning in brackets, briefly. He approved the exact wording beforehand.
**Changed:** the dropdown now reads "בכל שינוי או לחיצה (רץ בכל פעם שהוא משתנה, דולק או כבוי)", "עובר למצב מסוים (רץ ברגע המעבר, למשל כשנהיה דולק)", "הערך עולה מעל מספר (למשל טמפרטורה מעל 28)", "הערך יורד מתחת למספר (למשל טמפרטורה מתחת ל-18)", and a one-line explanation under the choice (he, en, ru). The summary sentence of a scenario keeps its short wording.
**Verified:** 96 JS tests pass; syntax checks. **Not verified:** how the longer labels fit the phone's native dropdown (they may wrap to two lines) and the owner's reading of the new texts on a real screen.

## 0.47.2 — The microphone button came back (bug in 0.47.0)

**Reported by the owner (screenshot):** the voice assistant button disappeared from the home screen.
**Root cause (found in the code, reproduced by a new test):** 0.47.0 added three voice options (`continuous`, `voice_shopping`, `voice_secretary`) and the function that answers "voice settings" for every signed-in user read them with `cfg[...]`. A voice configuration saved by an older version does not contain them, so the call failed with a KeyError, the app received no voice settings and showed no microphone. My 0.47.0 test only used a freshly created configuration, so it did not catch this.
**Fixed:** missing options now default to on (`cfg.get(...)`). **Verified:** 224 Python tests pass (new: the public voice settings are built from a configuration saved by an older version) plus the same 2 environment-related failures; 96 JS tests pass. **Not verified on the owner's server:** that this is the only reason the button vanished (it matches the symptom and the code path, but his logs were not seen).

## 0.47.1 — Scenario trigger wording, and "any change" (one button, one scenario)

**Reported by the owner (two screenshots of the "when" step):** the state list read "פתוח" twice (open and unlocked), showed the raw words "home" and "not_home", and "הופך למצב / עולה מעל / יורד מתחת ל" were not clear; wants one free button of a wall switch to toggle a group on every press.
**Changed:** the state picker now uses its own plain words: on = "דולק או פעיל", open = "פתוח (דלת או חלון)", unlocked = "לא נעול", locked = "נעול", closed = "סגור", off = "כבוי", home = "בבית", not_home = "לא בבית" (he, en, ru); the mode words are "הופך להיות / גבוה מ- / נמוך מ-" (above and below are numbers only). New trigger mode **"משתנה (כל שינוי)"** for triggers: the scenario runs on every real change in either direction (not when the device comes back from unavailable / unknown), so one scenario with a group's "toggle" action turns a group on and off with each press. Scenario texts say "בכל שינוי של <device>". Server validation accepts the new mode for triggers only (the extra "only if" condition does not offer it).
**Verified:** 223 Python tests pass (1 new: validation and the edge logic of "any change") plus the same 2 environment-related failures; 96 JS tests pass; syntax checks. **Not verified on the owner's switch:** that his free button reports a state change on every press (he reported that its state flips on/off in the app, which fits) and that a scenario with the group "toggle" action runs from it end to end; the new wording on a real screen. The system's own device pages and the native dropdown shape are not changed.

## 0.47.0 — Voice: conversation mode, add to the secretary, more shopping phrases (all switchable)

**Requested by the owner:** after an answer the assistant should keep listening without pressing the button again; it should add to the secretary (tasks / reminders) and to the shopping list; each as a switch in the settings that can be turned off.
**Changed:** (1) *Conversation mode*: after the answer has been spoken the assistant listens again by itself; it ends on silence, on "תודה / סיימנו / די / עצור / להתראות", on the close button, or after 8 answers in a row; it works only when spoken answers are on and does not start when the reading aloud failed or the assistant is waiting for a yes/no. (2) *Secretary by voice*: "תזכיר לי מחר בשעה 8 להתקשר לרופא", "תוסיף משימה …", "תוסיף למזכירה …", "תקבע פגישה … ביום שלישי" become secretary items through the same parser as the secretary's smart-add box (date words, hours, weekday names), the assistant says what it saved; a retried request cannot add twice. Hebrew phrasing only. (3) *Shopping by voice*: the existing feature now also understands "תרשום / תכתוב … ברשימת הקניות", "… לרשימת הקניות שלי", "… לקניות". (4) Three switches in Settings → Voice: conversation mode, add to the shopping list by voice, add to the secretary by voice (all on by default; when off the sentence goes to the normal conversation agent).
**Verified:** 96 JS tests pass (4 new: reminder with date and time, task and appointment, questions and device commands are not taken for the secretary, extra shopping phrases) and 222 Python tests pass (1 new: the three options default on and can be off) plus the same 2 environment-related failures; syntax checks. **Not verified on a real phone:** that conversation mode works in the Android app's WebView (the microphone may ask permission again for each listening turn; that depends on the app and on HTTPS); that the microphone does not hear the assistant's own voice at the start of the next turn (a 0.6 s pause is used); how well the owner's spoken sentences are recognised by the speech engine; the secretary saving as the owner's own user. English and Russian users get the new answers in their language but the spoken phrases for the secretary are understood in Hebrew only.

## 0.46.2 — Uploaded pictures are a library on disk, never deleted silently

**Reported by the owner:** a picture uploaded earlier worked, and after the latest update it is no longer there; asks where to give it to a room again.
**Root cause: not found.** The code stores each picture as files in the `infinitix_images` folder and a record per room in the INFINITIX settings file; I could not reproduce the loss from the code, and I cannot see the owner's server. **Changed so that a lost record can no longer lose the picture, and so the cause can be seen:** the "My uploaded pictures" row now lists the files that are really on the server's disk (newest 60), not only those a room currently uses, so a picture whose room record is gone can be given to a room again; replacing or clearing a room's picture no longer deletes the file (before, the last room to drop a picture deleted its file); "use this uploaded picture" accepts any file in the library. New read-only command `infinitix/image/library`.
**Verified:** 221 Python tests pass (images tests updated to the new rule and extended: the library lists the file after the room was cleared, and it can be assigned again) plus the same 2 environment-related failures; 92 JS tests pass; syntax check. **Not verified:** that the owner's earlier picture is still on his disk (it may already have been deleted by the old rule or lost with the settings file); the screen on a real phone. Disk use now only grows (each picture about 100-300 KB); there is no delete button for library pictures yet.

## 0.46.1 — Bell beside the microphone; "disconnected" wording

**Reported by the owner (screenshot):** the bell was hidden under the microphone button; a device entry said "not responding" instead of "disconnected".
**Changed:** in the top bar the bell is pinned in the same corner as the microphone, at the same height and size (44 px on phones, 46 px on tablets and desktops), and sits right beside it when the microphone is shown (home screen); on other screens it takes the corner. In the wide side rail it stays in the rail. Bell entries and the event log now say "disconnected" / "reconnected" (he, en, ru).
**Verified:** 92 JS tests pass; syntax check. **Not verified:** the new position on a real phone, tablet and desktop (it was set from the owner's screenshot and the microphone's own CSS, not rendered here), and RTL placement on every screen with a top bar.

## 0.46.0 — Event log: systems, users, cameras, notifications

**Requested by the owner:** one log that shows what happened at home and who did what (alarms, locks, devices going offline, cameras, who got a notification and when), grouped by systems / users / cameras, and saved.
**Changed:** the existing audit log (own file, administrators with the technician login, no edit or delete) gained three groups. *Systems*: alarm armed / disarmed / triggered, lock locked / unlocked / jammed, door or window opened / closed, smoke, leak, and a device of the app that stopped answering / answered again (the person's name when someone caused it through the home system, otherwise "the home"). *Cameras*: motion at a camera's sensor, camera offline / online. *Notifications*: each phone push, with its kind, each phone service, the person who owns it and whether the home system accepted it (text stored only for alarm, camera, smoke, leak, door and energy pushes; never for shopping). House events keep their own budget of 5,000 entries, so they never push out the 2,000 administrative entries (sign-ins, technician, users, security, changes). The screen has a chip per group, shows the recipients, and the CSV download includes them. Devices that go offline within 90 s of start-up, devices the app does not use, and the same event within 30 s are not logged.
**Verified:** 221 Python tests pass (4 new: house events by group and who caused them, no start-up noise, push log and hidden list text, separate budgets) plus the same 2 environment-related failures; 92 JS tests pass; syntax check.
**Not verified on a real home:** the quantity of entries a real house produces (the 5,000 budget may cover days, not months, in a busy house); that a real alarm panel reports the person's name; the screen on a phone. **Not possible:** a push entry means the home system accepted it for that phone service, not that the phone received it or the person read it. **Not built:** a rule that logs "alarm was not armed by 23:00" (nothing records a thing that did not happen); it needs a separate decision on the time and who is expected to arm.

## 0.45.4 — Notification bell; "unavailable devices" removed from the dashboard

**Requested by the owner:** remove the "N unavailable" chip from the dashboard; add a bell (top bar, at the end side; top of the side rail on wide screens) with a notification centre, a dot on the bell when something new arrives, and no dot once the list has been opened.
**Changed:** new `bell.js`. Entries are written when a condition starts (alarm triggered, lock jammed, door/window left open, device not answering for over a minute, or unknown 20 s after start) and not repeated while it lasts. The log (last 50) is kept in this device's browser storage only. Opening the list marks all read (the dot disappears) and the list can be cleared. The unavailable chip was removed from the status band and no longer changes the "a few things to check" verdict; unavailable devices now appear as bell entries instead. Texts in he/en/ru.
**Verified:** 92 JS tests pass (3 new: which conditions become alerts, the one-minute / start-up grace, texts in all languages); syntax check of the changed modules. **Not verified:** how the bell looks and sits on a real phone, tablet and wide screen; behaviour on a real home with real events; that the log survives the Android app's storage clearing. The bell only sees events while the app is open (no server-side history); the log is per device, not shared.

## 0.45.3 — The screens say INFINITIX, not Home Assistant

**Requested by the owner:** for commercial and licensing reasons the product must not present itself as "Home Assistant".
**Changed:** in all Hebrew, English and Russian screen texts (about 190 strings, 8 files) "Home Assistant" and "HA" now read INFINITIX; the set-up text shown when adding the integration (strings.json, he, en) and one server error message were changed the same way. Where a plain replacement would have made a privacy or security statement false or empty (for example "the password goes to INFINITIX and is not stored by INFINITIX"), the text now says what is true: the password goes to the system server and is not stored by the app (about 24 such strings were rewritten by hand in the three languages). "Home Assistant OS" became "the system". Technical identifiers (code, API names, the integration domain, file names) and code comments were not changed.
**Kept on purpose:** the About screen credit ("INFINITIX runs on Home Assistant, a project of the Open Home Foundation; Home Assistant is a trademark of the Open Home Foundation") and `THIRD_PARTY_NOTICES.md`, because they are the licence and trademark attribution. README and docs on GitHub were not changed.
**Verified:** 89 JS tests pass (1 new: no screen string names Home Assistant or HA, except the About credit); 217 Python tests pass plus the same 2 environment-related failures; syntax and JSON checks. **Not verified:** a read-through of every changed sentence on screen. In technician instructions that point to screens or files that belong to the platform (for example the configuration file, the Energy dashboard, Settings → Dashboards) the text now says INFINITIX or "the system", which is the product's name but not what a technician will see in those places. **Legal:** whether the product may keep the About credit, and whether naming Home Assistant in the README or on GitHub is acceptable, is a question for an open-source lawyer; this report does not decide it.

## 0.45.2 — "N unavailable": tap to see which devices

**Question from the owner:** what does "4 unavailable" mean.
**Explanation given:** the count is of devices shown in INFINITIX whose state in Home Assistant is "unavailable" (off, no power, no WiFi, empty battery, integration not running), or that Home Assistant no longer knows at all.
**Changed:** the chip is now a button; it opens a list of those devices (name, room, reason, entity id) with a short explanation in he/en/ru.
**Verified:** 88 JS tests pass (1 new: the list and the two reasons); syntax checks. **Not verified:** on the owner's phone with his four devices; which four they are.

## 0.45.1 — "A few things to check": all chips visible without swiping

**Found from the owner's report:** on the phone the status chips (alarm, locks, unavailable devices…) were one sideways-scrolling row and the last ones were cut off.
**Changed:** on phones the chips are now a two-column grid of equal tiles that wrap; every chip is visible at once, long texts wrap inside their tile, and a lone last chip spans the full width. Tablet and desktop layouts are unchanged.
**Verified:** syntax check, 87 JS tests; the layout was rendered in a headless browser at 390 px with five chips (including a long text): all visible, two columns, wrapping. **Not verified:** on the owner's phone with his real chips and in the dark / glass templates (the test page had no theme colours).

## 0.45.0 — Weekly weather forecast window

**Requested by the owner:** tap the weather chip on the dashboard to open a floating window with a designed weekly forecast.
**Changed:** the weather chip is now a button. It opens a window with the current conditions (temperature, condition, humidity, wind, pressure when the entity has them) and seven day rows: day and date (today highlighted), condition icon, chance of rain, low, a temperature-range bar and high. The data is Home Assistant's own daily forecast of the weather entity chosen in the setup (`weather/subscribe_forecast`), updated live while the window is open; entities without a daily forecast show a clear message. Hebrew, English and Russian; keyboard accessible.
**Verified:** 87 JS tests pass (4 new: rows and today, no-forecast and loading messages, no crash without an entity, forecast text is escaped); syntax checks; the card was rendered in a headless browser with sample data at phone width and looked at (icons there are emoji because Home Assistant's icon element does not exist outside HA). **Not verified:** inside Home Assistant on a real phone and tablet; with the owner's real weather entity (whether it offers a daily forecast, and which fields such as rain probability it fills); dark and glass design templates.

## 0.44.9 — Uploaded pictures shown first in the picture gallery

**Found from the owner's report:** the "INFINITIX gallery" button must show the pictures he uploaded.
**Changed:** the gallery tab of the picture editor now starts with "My uploaded pictures" (thumbnails of every picture already uploaded for any room or scenario), followed by the built-in drawings. The same row was removed from the "My picture" tab so it is not shown twice. Thumbnail styling added.
**Verified:** syntax check; 83 JS tests pass; the server side (reuse) is the one tested in 0.44.8. **Not verified:** the look of the thumbnail row on a real phone.

## 0.44.8 — Personal scenarios edited from Settings; reuse of uploaded pictures

**Found from the owner's report:** (1) a ✎ button was still on personal-scenario tiles; he wants it in Settings under "My home editing" (עריכת הבית שלי); (2) the picture editor's "gallery" only shows the built-in drawings, never the pictures he uploaded.
**Changed:** (1) the ✎ is gone from the tiles; Settings → Design → "My home editing" now lists the personal scenarios with an edit button each. (2) In the editor, the "My picture" tab now also shows the pictures already uploaded for any room or scenario; one tap uses it for this item (server command `infinitix/image/use_file`, no second upload, needs the design permission). A file can serve several rooms: it is deleted only when the last item using it is cleared or replaced.
**Verified:** 217 Python tests pass (1 new: reuse, shared file kept until the last use is cleared, unknown or path-like file names refused) plus the same 2 environment-related failures; 83 JS tests pass; syntax check of the changed files. **Not verified:** the look of the new thumbnail row and the settings list on a real phone; the editor's save flow for a reused picture was exercised through the server command, not by tapping in the app.

## 0.44.7 — Pencil buttons only in Settings; honest picture storage errors

**Found from the owner's report:** (1) pencil buttons floated over every room, scenario and banner on the dashboard; (2) an uploaded picture was gone after a restart.
**Changed:** (1) the pencil buttons are gone from the dashboard; the pictures are changed only from Settings → Design (room and scenario list, banner, splash), where they already existed. (2) After writing a picture the server now checks both files are on disk and answers with an explicit "storage failed" error (HTTP 507) when the folder is not writable or full, and logs the folder used; before, such a failure appeared as a generic error and the screen could keep showing the local preview.
**Verified:** 216 Python tests pass (1 new: unwritable storage gives 507 and no entry is stored) plus the same 2 environment-related failures as before; 83 JS tests pass; existing tests cover upload, serving, replace, clear, and that a general settings save keeps the pictures. **Not verified:** the cause of the vanishing picture on the owner's system. The code path stores files in `<config>/infinitix_images` and the list in `.storage/infinitix`; no code path that deletes them on restart was found. It was not reproduced on real HA, and it is not known whether the upload really succeeded (a failed upload could have looked like a saved one).

## 0.44.6 — Voice: show why the spoken answer is unavailable

**Found from the owner's report:** replaying the answer says "reading aloud is not available" with no reason, so a missing text-to-speech engine in the pipeline cannot be told apart from a failure.
**Changed:** the note now ends with the pipeline's error code and a short message (for example `tts_unavailable` or the code Home Assistant returned). No other behaviour changed.
**Verified:** syntax check; 83 JS tests pass. **Not verified:** which code the owner's pipeline returns; whether his pipeline has a text-to-speech engine for Hebrew.

## 0.44.5 — Voice: second playback route for the Home Assistant app (Android WebView)

**Found from the owner's report:** inside the Home Assistant Android app the spoken answer was still reported as blocked after 0.44.4.
**Changed:** the same tap also unlocks a Web Audio context; if `<audio>` playback is refused, the answer is fetched, decoded and played through Web Audio. Closing the panel stops either route. The ▶ button stays.
**Verified:** syntax check; 83 JS tests pass. **Not verified:** on the owner's Android device and the HA app WebView (not reproducible here). It is also not known whether 0.44.4 had finished loading in his app (the app caches the frontend).

## 0.44.4 — Voice: spoken answer no longer blocked by the browser

**Found from the owner's report:** the panel showed "the browser blocked playback, press ▶". The answer arrives from the server after the tap, and browsers refuse sound that starts outside a tap.
**Changed:** the tap that starts listening (and the send button) now unlocks one shared audio element with a silent clip; the spoken answer is played on that same element. The ▶ replay button stays as the fallback.
**Verified:** syntax check of the changed files; 83 JS tests pass. **Not verified:** on a real phone or tablet (Chrome, Safari, the HA app WebView). Some browsers may still block; in that case the ▶ button remains.

## 0.44.3 — Voice: the app says what was done after a command

**Found from the owner's report:** "turn on the kitchen light" works, but nothing confirms it. Home Assistant's own conversation agent can answer an action with empty speech, so the app showed no answer.
**Changed:** the conversation answer now also carries the names of what the agent changed (`done`, only when the response type is `action_done`, never on an error). When the agent gave no text, the app shows and speaks "בוצע: <name>." (he/en/ru), or "בוצע." when no names came back. When the agent does give text, that text is used unchanged. (0.44.2, the fallback to the browser recogniser when a pipeline has no speech-to-text, is part of this package; its release job was still queued at GitHub when this was built.)
**Verified:** 215 Python tests pass (1 new: empty speech with names, de-duplication, a given speech text kept, an error never claims anything was done) and 83 JS tests pass; syntax check of the changed files; the same 2 environment-related Python failures as before. **Not verified:** on a real device with Hebrew speech and the owner's pipeline; what Home Assistant returns in `data.success` for each language and intent (the field is read defensively; if it is empty the generic "בוצע." is shown).

## 0.44.2 — Voice: a pipeline without speech-to-text falls back to the browser

**Found from the owner's screen:** "משהו השתבש (validation-error: the pipeline does not support speech-to-text)". Home Assistant refused the run because the selected Assist pipeline has no speech-to-text engine; the app only recognised error codes starting with `stt`, so this one was shown as a generic failure instead of using the browser recogniser.
**Changed:** an error whose code or message mentions speech-to-text is now treated as "no engine", so the browser recogniser takes over (needs HTTPS and a browser with speech recognition) and the panel says so.
**Verified:** 83 JS tests pass; syntax check. **Not verified:** the fallback on a real device (not run); Hebrew quality of the browser recogniser; the real fix, which is adding a speech-to-text engine (Whisper) to the pipeline in Home Assistant.

## 0.44.1 — Voice panel: opaque background, visible error code

**Changed:** the voice panel (`.vc-sheet`) now has a solid background (the theme surface laid over the theme background) and a thin border. In the glass and edge templates the surface colour is semi-transparent, so the home screen showed through the panel. When the voice request fails with a code that has no translation, the panel still says "משהו השתבש" and now adds the code and message in small text, so the cause can be read from the screen.
**Verified:** 83 JS tests pass; the changed files pass a syntax check. **Not verified:** the panel in a real browser in the glass/edge templates (no screenshot taken); the cause of the owner's "משהו השתבש" on the voice button: not found, the code is not known yet. It is not the missing-microphone or HTTPS message (those have their own texts).

## 0.44.0 — Dashboard management removed (owner's decision); focus on buttons and device groups

**Changed:** the whole dashboard-management feature (stages A–D, 0.39.0–0.43.1) is removed from the product: the technician tile and screen, all `infinitix/dashboards/*` commands, the runtime overlay, kiosk button and device identity in the app, and the server store loader. The data already saved on an installation (`.storage/infinitix.dashboards` and its backups) is **not deleted or changed** by this version, so the feature can be brought back later without losing anything. Toggle and device groups (0.42.0) are unchanged; the few shared labels the groups page used were moved into its own strings.
**Verified (automated):** 214 Python tests and 83 JS tests pass (the dashboard tests were removed with the feature). Every ES-module file passes a syntax check and every `import` points to an existing file.
**Verified (real HA 2026.11.1, Chromium):** a clean Home Assistant with an existing `infinitix.dashboards` file in place: the integration sets up from its real config flow with no error, the file is byte-identical afterwards (same SHA-256), `infinitix/dashboards/list` answers `unknown_command`, the groups state command works, the panel renders, the technician screen shows "תרחישים" and "קבוצות מכשירים" and no dashboards or kiosk tile. The one browser console error ("Object") is the unhandled rejection from commands that do not exist on this test home (secretary/prices) that was already present before.
**Not verified:** a phone or tablet; an upgrade of an installation that has the old browser cache (clear the cache after updating); that a later re-introduction of the feature reads the preserved file (it was designed to).
**Environment note:** 2 Python tests (`test_alarms::test_alarm_flows`, `test_music::...relay_and_admin_only`) fail in the rebuilt test environment, identically on 0.43.1; not investigated.

## 0.43.1 — Technician menu: one entry; real rollback test 0.43.0 → 0.42.0 → 0.43.0

**Changed:** the separate technician tile "שחזור מצב קיוסק מרחוק" is removed; "ניהול דשבורדים" is the only entry (the kiosk reset stays in its "מכשירים ושיוכים" tab). A restored draft no longer carries an extra `restored_from` field (nothing read it), so a draft has exactly the shape older versions write.
**Verified (real rollback, executed, not read from code):** a clean Home Assistant 2026.11.1, the integration installed through its real config flow, 0.43.0 data created through the real commands (two published versions, a save-as version, a protected version, restore points, a restored draft). Then: HA stopped, code switched to the published 0.42.0 (from the repository), HA started. Results: HA and the integration came up with no error in the log; `infinitix.dashboards` was byte-identical after startup and after list/get/resolve calls (same SHA-256); 0.42.0 listed the dashboards and showed the draft; a new command of 0.43.0 answered `unknown_command` (no crash). A real write by 0.42.0 (draft save + publish) kept every earlier version byte-identical, kept the protected flag, left other dashboards and drafts identical, and added one new version of its own; the only side effect was an empty `deleted` list added at the top level. Back to 0.43.0: all 8 versions, the protection and the draft were present and usable, and a restore worked again. **Finding:** when 0.42.0 saved a draft that 0.43.0 had created by a restore, it dropped the informational `restored_from` field of that draft (versions untouched). That field is removed in this release, so this no longer applies to drafts created from now on.
**Verified (automated):** 284 Python tests and 94 JS tests pass. **2 Python tests fail in the rebuilt test environment (`test_alarms::test_alarm_flows`, `test_music::...relay_and_admin_only`) and fail identically on the unmodified 0.43.0 code in the same environment; they drive real third-party config flows and are environment related, not caused by this change; not yet investigated.** The collected count is 286, not the 287 of the previous run; the reason was not investigated.
**Not verified:** real phone or tablet (the tests the owner asked for in 0.43.0 are still to be run by hand), a rollback on a real customer installation.

## 0.43.0 — Dashboards, stage D: versions, protection, restore

**Verified (automated):** 287 Python tests (10 new) and 94 JS tests pass. Save-as makes a named snapshot of the draft (or of the live content when there is no draft) and changes neither the live dashboard nor the draft; an empty name is refused. At most 3 protected versions per dashboard (the "before upgrade" backup counts); a fourth is refused until one is released. A protected version cannot be deleted by hand and is never removed by clean-up; the live version cannot be deleted; clean-up keeps 10 regular versions and removes only the oldest regular one that is not live. Rename/comment. A version cannot be reached through another dashboard's id. Restore: first a restore point of what is live (skipped when the newest version already is exactly that, so a double click makes no second backup), plus a restore point of an open draft that would be overwritten (skipped when that draft equals a stored version), then the version goes into the draft only: the live content and the live version id are untouched. Restoring the live version with no draft is a no-op. A dashboard that was never published cannot be restored. Replaced pictures are listed (`images_not_restored`) and are not restored. Version preview only resolves a version whose content matches its own hash. Every command refused for a read-only user and without `confirm` where required; preview of a version is for administrators with the technician login only.
**Verified (real HA 2026.11.1, Chromium):** the versions list in the dashboard editor (type, live, protected, date, note), save-as with an empty name refused and then saved, protect with confirmation, delete disabled for protected/live and refused by the server, the 4th protection refused (`protected_limit`), preview of an older version (banner, its colours, exit returns to the editor), restore as a draft (modal says nothing is published and shows the number of changes; live content unchanged; the draft shows the old values; one restore point added), a regular user is refused on every command and cannot preview a version, the audit log records each action (also refused ones, marked failed), data survives a full HA restart (versions, protection, open draft).
**Not verified:** a phone or tablet, screen readers, restoring across a very large number of versions on screen, a downgrade run (by reading the code, an older 0.4x version does not check draft keys or version types, so the extra `restored_from` field in a draft is harmless; not executed).
**Known limits (as approved):** a version keeps a reference to the picture that existed then; a picture that was replaced afterwards is not brought back (stage G). No comparison between versions yet (stage G); the restore dialog only shows how many values differ.

## 0.42.0 — Scenarios: toggle and device groups (plan stages 1–3; stage 4 NOT built)

**Verified (automated):** 277 Python tests and 94 JS tests pass (13 + 4 new). Server rules: only light/switch/fan/input_boolean can be toggled or grouped (lock, alarm, cover, climate, media_player, siren, valve, vacuum, water_heater, script refused); an entity marked excluded is refused when added and skipped when a group runs; group names unique ignoring case/spacing; empty, duplicate and over-long groups refused; group toggle rule (any available member on → all off, else all on), unavailable/missing/excluded skipped and reported, nobody available → no action; confirmation reasons enforced on the server (more than 5, several rooms, whole home, turning on, partial) and the technician's relaxation only for small safe groups; per-member permission (a read-only user's run touches nothing and says "not permitted"); double press while running → `busy`; a failing service is reported as failed, never success, and nothing is rolled back; group in use cannot be deleted; extended scenarios validate with the ordinary trigger/day/Shabbat rules, an ordinary scenario that gains toggle moves atomically (a refused save keeps the original), id clashes refused; flag off → no run, no dashboard button, nothing deleted; restart keeps groups/exclusions/scenarios; downgrade tool writes a full backup file, switches the feature off, deletes nothing, and the ordinary scenarios still pass the older validator; users and admins without the technician login are refused on every management command.
**Verified (real compatibility check):** release 0.41.0 (unpacked from the published repo) was started on data that contains `infinitix.scenario_ext` with a group, an extended scenario and a `state_change` trigger: it loads, lists its scenarios, saves the ordinary list, and leaves the extended file byte-identical. (Before the design was changed, putting `toggle`/`group_id`/`state_change` inside `infinitix.config` was shown to break the older version, see docs/SCENARIO_TOGGLE_PLAN.md.)
**Verified (real HA 2026.11.1, Chromium, RTL Hebrew, real clicks):** switch on from the technician screen, mark an entity excluded (it disappears from the group member list; the server refuses it and a cover even when the screen is bypassed), create a group, groups section and "toggle" chip in the scenario builder, saving moves the scenario to the extended store and leaves the ordinary list alone, running it from the page, a regular user (Dana, phone width) sees the group tile with "0 of 2 on / pressing turns the whole group on", the confirmation names the reason before turning on, the result toast shows succeeded/failed/skipped, the downgrade dialog lists the extended scenarios and the validity of the ordinary ones, switching off hides the tiles and the extended scenario button at once.
**Test fixture caveat:** the live test home's "Living dimmer" is a template light that mirrors `input_boolean.night_mode`, so a group of those two behaves as one device in the live run; the group logic itself is verified with independent devices in the automated tests.
**Not verified:** real switches/relays and any hardware, a phone or tablet, screen readers, the Companion app, the downgrade tool's file download in a browser other than Chromium, groups bigger than a few members on screen. **Stage 4 (a toggle between two wall switches, `state_change` trigger) is not built**; it needs the hardware checks listed in the plan first.
**Known limits:** extended scenarios can only be created and edited by the technician; ordinary users still create ordinary scenarios exactly as before. A scenario that uses toggle or a group does not run in an older INFINITIX version (it is not deleted and returns after upgrading). The "several rooms" confirmation counts a device with no room as another room.

## 0.41.0 — Dashboards, stage C: devices, assignments, runtime (flag off by default), kiosk, preview

**Verified (automated):** 264+ Python tests and 90 JS tests pass. New: device registration and the 15-minute last_seen limit (no write on repeated resolves), device cap and browser_id validation, assignment rules (one per device, kiosk only for devices, draft-only assignment saved with a warning and not applied), explicit transfer (same name never carries an assignment), kiosk recovery modes, deletion refusal naming the affected devices/users, runtime flag refuses to turn on without a usable default, old files without stage C fields load with the flag off, rotation/resize never change the assignment, admin/user permission refusals (users and admins without the technician login are refused on every new command), kiosk exit with the technician password and lock-out, preview only for administrator with technician login, restart keeps assignments.
**Verified (real HA 2026.11.1, Chromium, RTL Hebrew, real clicks; admin on desktop 1100 px, regular user at 820x1180 tablet size):** flag off = existing screens; flag on applies only the published dashboard (a draft-only assignment shows the default and the administrator sees the reason, the user does not); night template, renamed and reordered tab, hidden cameras view applied; hidden views and settings redirect to home; locked kiosk has no menu and a lock button, exit with the technician password; admin with technician open is not locked; preview banner and exit leave assignments unchanged; resize/rotation left the assignments identical; clearing localStorage created a new unassigned device; admin recovery (disable kiosk) worked; turning the flag off returned the user to the existing layout immediately; a regular user got "unauthorized" on devices, assignments and runtime_set. Screenshots of the devices screen were taken.
**Not verified:** a physical tablet or phone, the Companion app, a real wall display left running for hours, a technician password actually set on the live instance (tested only in automated tests), screen readers/keyboard-only, the 5-minute re-resolve of a running display in a real browser over time.
**Known limits:** kiosk is a display mode, not security; it cannot hide Home Assistant's own sidebar/toolbar. The "floors" view has no screen of its own, so hiding it has no effect. Unrelated and pre-existing: the live test HA lacks the secretary/prices commands (two unknown_command results on load).

## 0.40.1 — Scenario builder: the safety note no longer says alarms are impossible

**Verified (real HA 2026.11.1, Chromium, the scenario builder on screen):** with an alarm panel on the dashboard, its row appears in the device list; ticking it shows the three arming buttons "דרוך – מחוץ לבית / בבית / לילה"; the note under the list was out of date (it still said alarms are not possible) and now says a scenario can lock and arm, and cannot unlock, open gates or disarm.
**Not verified:** a real alarm panel (Risco / PIMA / Paradox) and a panel that needs a code to arm (arming from a scenario then fails and says so); real phones.
**Note:** the arming buttons appear only after the alarm row is ticked, like every other device.

## 0.40.0 — Dashboards, stage B: management screen (create, duplicate, rename, default, delete, built-in views, draft, publish)

**Verified (automated, 249 Python tests and 80 JS tests pass; 45 + 1 of them are dashboards):** create gives a valid draft with open permissions and a unique name; duplicate gets new dashboard and view ids, no history, no assignments, is not the default and keeps `base_dashboard_id`; view rules (at least one visible, a hidden view cannot be the default, hiding the default is refused, no duplicate id, a rename never changes the id, an invalid icon falls back to the view's own icon, unknown types are refused); autosave creates no version and a draft identical to the live content is dropped; publish makes a regular `pre_publish_backup` of the previous published version and then a `published` version, neither protected, the backups count in the limit of 10 regular versions, the protected initial version is never pruned; a double publish with the same `request_id` creates one version; a second publish with nothing new is refused; a failed write during publish leaves the previous version live and allows a retry; delete is refused for the default, the last dashboard, an assigned dashboard (code ready for stage C), a protected version, a wrong typed name; delete is soft (kept in `deleted`, 10 newest); changing the default leaves exactly one default; every write command is refused for a normal user and for an administrator whose technician login is not open (checked on the server).
**Verified (real HA 2026.11.1 in Chromium, desktop 1100 px and phone 400 px, RTL Hebrew, real clicks):** the tile on the technician dashboard opens the screen; create (modal), edit views (hide, rename, move, default radio), status "שומר…" then "נשמר" after the debounce, hiding the default view is refused with a message, a draft changes nothing for `resolve`, publish with a double click gives one version and the badge changes from "טרם פורסם" to "מפורסם", the badge "מפורסם · יש טיוטה שלא פורסמה" appears for a published dashboard with a draft, leaving with a pending change shows the warning, duplicate, set default (confirmation), delete (refused without typing the name, then done); after restarting HA the drafts, published versions and the default are still there; `infinitix.config` checksum unchanged; the audit log shows create / publish / set_default / delete and the refused delete.
**Not verified:** a real phone or tablet; a real wide-screen monitor; screen readers and keyboard-only use (focus order was not tested); a network failure in the middle of autosave in a browser (the failure path with a local copy is code only; the server side failure is tested); the local backup restore (`dmg_restored_local`) on a real device; more than a handful of dashboards; the "design" permission set to off for an administrator (administrators always have it).
**Known limits:** the app still shows the existing home for everybody: choosing a dashboard per user or device and applying views to the screens come in the next stages, so editing views has no visible effect on the household yet; theme, kiosk and view-permission fields exist in the data and are validated on the server but have no screen yet; deleted dashboards are kept aside but there is no screen to bring one back; a regular user cannot reach the screen and the server refuses their commands.

## 0.39.0 — Dashboards, stage A: separate storage, safe migration, resolve logic, read-only API (no visible change)

**Verified (automated, 236 Python tests pass, 31 of them new):** the initial dashboard mirrors today's settings (theme, template, tablet hide-nav, 7 built-in views) and the config object is not modified while building it; the first version is protected, named "לפני שדרוג מערכת הדשבורדים" and keeps picture references only (no picture data); malformed files, orphan versions, duplicate ids and a missing default are rejected; resolve order device → user → role → property default → safe default, skipping a draft / forbidden / missing dashboard (an administrator is never locked out); screen traits only produce a suggestion and a rotation / resize never changes the applied dashboard; first run creates the file and a backup and leaves `infinitix.config` byte-identical (version not raised); a second start changes nothing; a damaged file is kept untouched with a copy, the app loads and resolve answers a safe default; a failed write leaves the old structure working; a normal user is refused every command except `resolve` (checked on the server).
**Verified (real HA 2026.11.1, 3 restarts):** `infinitix.dashboards` and `infinitix.dashboards.pre_init` were created once; `infinitix.config` checksum identical before and after; after a restart the dashboards file is byte-identical (nothing duplicated); admin gets list / status / assignments / versions, user "dana" gets only `resolve` (others `unauthorized`); a truncated file: Home Assistant's own Store set it aside as `.corrupt.<time>` and the integration started and answered normally.
**Not verified:** the new "recovered" status text on a live HA (covered by an automated test only); behaviour with a very large home; a real power cut during a write (the write uses Home Assistant's own atomic Store, which was not tested here by cutting power); real phones / tablets. The new data is not used by the app screens yet, by design.
**Known behaviour:** when the file has broken JSON, Home Assistant sets it aside and reports "no file", so a fresh default dashboard is created (status `recovered`, with the set-aside file name). Nothing is lost on disk, but a person has to restore from that file by hand until stage D adds proper restore.

## 0.38.3 — Disarming the alarm needs the phone's fingerprint / face / screen lock

**Verified (real HA 2026.11.1, Chromium with a virtual WebAuthn authenticator on localhost, real manual alarm panel):** with the setting on, confirming "disarm" asks the device to verify: verified → the alarm is disarmed; verification refused (wrong finger) → NOT disarmed, message shown; device without WebAuthn + fallback "allow" → disarmed with a message that it was not verified; same + fallback "block" → NOT disarmed; setting off → disarmed as before. Settings are validated (default on / allow). Python 204 tests pass.
**Not verified:** a real fingerprint / face sensor, real phones, the Home Assistant Companion app (its web view may not offer WebAuthn: then the fallback applies), iOS Safari, a Chrome tab opened over plain http.
**Limits (important):** this is a gate inside the INFINITIX app. It does not stop disarming directly in Home Assistant's own interface or from the alarm keypad. It needs a secure address (https or localhost) and a device with a screen lock. Nothing secret is stored: only a credential id in the browser's local storage, which is re-created (with the same check) if it is gone. Default fallback is "allow" so nobody is locked out with a siren on; set it to "block" once every device was shown to work.

## 0.38.2 — Scenarios can arm the alarm

**Verified (real HA 2026.11.1 with two manual alarm panels):** a scenario with "arm away" armed a panel that needs no code (disarmed → armed_away) and switched a light off in the same run; saving a scenario with "disarm" is rejected by the server; a panel that requires a code was NOT armed and the run reports "Arming requires a code…" as a failed step (no code is stored). Alarm entities are not hidden by default, so the scenario device list now includes them (code check; I did not click through the builder screens). Python 203 tests pass.
**Not verified:** a real alarm (Risco / PIMA / Paradox), the builder screens with the alarm row and its three buttons, a wall switch triggering the scenario, the confirmation dialog for house-wide runs with the alarm included.
**By design:** arming only (away / home / night). Disarming is never available from a scenario. If the panel demands a code to arm, arming from a scenario fails and says so.

## 0.38.1 — History health: Recorder capability check and technician screen

**Verified (real HA 2026.11.1, Playwright):**
- Recorder ON: status "Recorder פעיל והיסטוריה זמינה", 40 days / first and last record shown (from the statistics fixture I imported into my TEST instance only), the entity list classifies correctly: an energy sensor with total_increasing/kWh = OK; a power sensor excluded in configuration.yaml = "probably excluded from the Recorder"; a temperature sensor picked as power = unsuitable (device_class, state_class, unit); a light shows its state changes from History. "Check again" works; the energy pages show the status banner.
- Recorder OFF (config without it): status "Recorder אינו פעיל", the Hebrew how-to-enable screen replaces the overview and the habits tab, nothing invented, the forgotten-lights tab and real-time actions still work, no crash or blank screen.
- Habits are not shown before 10 days of history: the tab shows "למידת הרגלים: 0 מתוך 10 ימים" with a progress bar (unit-tested at 6/9.99/10 days). Calls used: recorder/info, recorder/list_statistic_ids, recorder/statistics_during_period, history/history_during_period, energy/get_prefs. Nothing reads the database file; no copy of history is stored.
- JS 79 / Python 202 tests pass.
**Not verified / limits:**
- Exclusion cannot be read from Home Assistant; "excluded" is an inference (an entity without history while others have some).
- A light's state-change count can lag by a few seconds after a change, because the Recorder commits in batches.
- State history is limited by purge_keep_days (default 10 days, exactly the habit minimum): the technician should raise it. Long-term statistics of energy sensors are kept far longer.
- Habit learning itself still runs on the existing local light-session capture (durations only), NOT yet on the Recorder; moving it to Recorder history is stage 5. The guard's learned threshold therefore still uses its own sessions (≥10 sessions) and is not yet gated by the 10-day rule.
- Real phones, real customer homes, large homes (hundreds of entities) not tested. There is no "test mode" in the product code; the fixture exists only in my test instance.

## 0.38.0 — Energy management, stage 1 of 6: Overview

Plan agreed with the owner: 1 Overview and sensors, 2 Tariff, 3 Forgotten lights, 4 Event log, 5 Habits and automations (real Home Assistant automations, only after a summary and explicit approval), 6 Energy Score. Home modes (Shabbat / guest / vacation) will live in Home Assistant entities only (stage 3).

**Verified (real HA 2026.11.1 with the recorder on, Playwright, 1200px and 400px):** the last tab and date range persist across reload; empty state card with what is missing, a link to Home Assistant's Energy settings and manual sensor picking; KPIs and 5 charts render from Home Assistant statistics. Checked against a known fixture that I imported into the TEST instance only (≈13.2 kWh/day): 7-day total 89.3 kWh, month so far 155.3 kWh, forecast 404.5 kWh and cost at 0.60 per kWh all match the fixture arithmetic. Without the recorder the page says so instead of failing. Python 202 / JS 75 tests pass (new: sources validation, calculation helpers).
**Not verified:** real consumption of a real home (the figures above come from my fixture, not a real meter); the Energy dashboard source (the test instance has none configured, so the "from Home Assistant" path is untested); live power and active-consumers KPIs (no power sensor in the test instance); the top-5 and category charts with real per-device sensors (empty state only); a custom date range on screen; real phones and tablets; the screen reader.
**Estimates only:** end-of-month forecast (straight line), category split (guessed from the device name unless the technician picks one), cost (kWh × one flat price until stage 2).
**Not built yet:** Energy Score, savings from automations, time-of-use tariff, budget, event log, per-room guard rules, habits beyond lights.

## 0.37.4 — Energy management moved to the technician dashboard

**Verified (real HA 2026.11.1, Playwright):** the energy management button is gone from the main Energy page; the technician dashboard has an Energy tile that opens the energy management page.
**Not verified:** on a real device. The larger energy-management specification the owner pasted (KPIs, score, charts, date range, per-room guard rules, habits actions, tariff schedules, event log) is NOT implemented in this version.

## 0.37.3 — Technician menu in the wizard; "Manage the home" moved to the technician dashboard

**Verified (real HA 2026.11.1, 1200px, Playwright):** opening the wizard from the technician dashboard keeps the side menu, with the wizard entry highlighted; clicking another menu item leaves the wizard and shows that tab; the "Manage the home" group is gone from the side menu; the technician dashboard has a new "Edit mode" tile that opens the home in edit mode. JS tests pass.
**Not verified:** phone layout of the wizard with the menu (the menu becomes a row above the wizard); leaving the wizard mid-step on a real device (the draft is saved by the wizard's own existing mechanism).
**Note:** the entries that were in the side-menu group (manage entities, scenarios, cameras, pairing, media, alarm) already exist as tiles on the technician dashboard; only "Edit mode" was added.

## 0.37.2 — Manage entities: Details button and icon picture grid

**Verified (real HA 2026.11.1, 400px emulation):** the row button reads "פרטים" and becomes "הסתר פרטים" when open; the expanded row has no raw `mdi:` text field, only the picture grid (58 icons); choosing an icon writes it to the working copy.
**Not verified:** how the icons render on a real phone/tablet (they are drawn by HA's own ha-icon), saved icon shown on dashboard cards for every card type.

## 0.37.1 — Duplicate button removed

**Verified:** code inspection: the "Manage systems and assign components" button in Settings opened exactly the same screen (`openManage`) as "Manage entities"; systems management is the card at the top of that screen. Button removed; JS syntax check passes.
**Not verified:** visual check on a real device.

## 0.37.0 — Manage entities redesign (3 stages)

**Verified (real HA 2026.11.1, desktop 1100px and phone-width 400px emulation, Playwright):** search always on top; filters behind a "Filters" button; active filter shown as a removable chip (removal works); Active / Inactive / (New) / All tabs with counts; expandable row (name edit autosaved to the server); floating bulk bar appears when selecting (sticky on desktop, fixed at the bottom on phone width); no page errors from the integration. JS tests: 69 pass.
**Not verified:** real phones/tablets (touch, keyboard, long lists), the New tab with real newly added devices, bulk card type on many real entities, "unavailable" entities with real offline devices (logic covered by unit test only), screen readers.
**Interpretation:** marked entities that are `unavailable` in HA are listed as Inactive (reverts to Active when they answer again; the marking itself is not removed).

## 0.36.1 — Active / inactive entities in Manage
**Verified:** node 68 (new: the three views split the inventory without overlap, disabled and switched-off entities count as inactive); live HA 2026.11.1: counts 12 / 5 / 17, the Inactive list shows 5, marking one moved it to Active (13 / 4), no page errors.
**Not verified:** on a phone, with hundreds of entities, and the wizard (it keeps the full list). "Inactive" here means not marked or disabled; an entity that is marked but currently unavailable in Home Assistant stays in Active, with its existing unavailable badge.

## 0.36.0 — Switch lights for the guard, autosave in Manage, fewer refreshes
**Verified:** pytest 201 (new: a switch with a light card counts as a light, domains of exclude / watts / learned data), node 67; live HA 2026.11.1: the guard status is returned, an edit in Manage entities reached the server by itself within about 2.6 s and the bar showed "Saved automatically", "Done" returned to settings, the property map tile turned on after a light was switched on with the throttled refresh, no page errors.
**Not verified:** guard and learning with real LANBON switches (the test instance has one light and no switch with a light card; the rule is tested, not the live path), the cause of the occasional freeze (not reproduced; the changes reduce work per update and add a record of stalls), autosave with a slow or dropped connection, autosave on a phone, a very large home (hundreds of entities).

## 0.35.0 — Energy management and habit learning
**Verified:** pytest 200 (new: learned warn time, session rules, learned time overriding the general one, tariff and learned-data cleaning), node 67; live HA 2026.11.1: the page opens from the energy page, four tabs render, the tariff and watts save, the guard settings tab loads, a real one-minute light session was recorded under Habits and the reset emptied it.
**Not verified:** the consumption figures and cost (the test instance has no Energy dashboard or energy sensors, so only the "cannot read / not set up" messages were seen); a learned time actually changing a warning (only the rule is tested, ten real sessions were not recorded); the page on a phone; the Settings → assets button (reached through the energy page in the test). The learning is per light, not yet per hour of the day.

## 0.34.0 — Phone push for forgotten lights
**Verified:** pytest 197 (new: the push carries the tag and two actions, a button answer turns the light off or postpones it, a foreign action is ignored, the message is cleared afterwards); live HA 2026.11.1 loads without errors from INFINITIX, the push switch shows on the energy page, the new category shows in My notifications and saves.
**Not verified:** any real phone: delivery, the two buttons in the Home Assistant app and the `mobile_app_notification_action` event, clearing the message, iOS versus Android differences. No phone was available.

## 0.33.0 — Energy guard
**Verified:** pytest 196 (new: the decision rules — time only, sensor room, snooze, exclude, grace, clearing — and settings clamping), node 67; live HA 2026.11.1 with the minimum warn time lowered to one minute for the test only: a light left on made the pop-up appear with a countdown, and without an answer it was turned off automatically after the grace time and the pop-up closed; the settings block appears on the energy page and saves.
**Not verified:** the "turn off now" and "keep on" buttons (only the rules behind them are tested), a real motion sensor (cancelling the pop-up when somebody returns), several screens at once, a phone push (this version shows the pop-up on screens only), behaviour after a Home Assistant restart while a pop-up is pending (it starts again from zero), real hardware lights. The shipped minimum warn time is 10 minutes.

## 0.32.0 — PRO template and map management
**Verified:** pytest 191, node 67; live HA 2026.11.1 in Chromium: selecting the PRO template turns the home screen into the map in the navy look, the Design page lists a picture row and a button for every floor, the button opens the map in edit mode with the tray (3 devices) and the upload button, a floor with a picture opens on it, no page errors.
**Not verified:** uploading a new picture through the editor dialog from the Design page (the upload itself was verified in 0.31.0 through the same endpoint), dragging a switch or fan pin, PRO colours on every secondary page (settings, manage, scenarios), real phones and tablets, template saved from a non-administrator personal choice.

## 0.31.1 — PRO pictures on the property map tiles
**Verified:** pytest 191, node 67; live HA 2026.11.1 in Chromium at 1280, 820 and 420 px: all pictures load (288 px, shown at 84 / 64 / 52 px), idle tiles are dimmed, the layout stays right-to-left.
**Not verified:** the active glow and the all-unavailable look on real devices (the test instance has a light and a blind that are off); the MDI fallback with a deleted file; real phones. Deviation from the supplied instructions: the pictures are served from the integration, not from `/local/...`, and are 288 px copies of the originals (transparency unchanged), because the originals are 1254 px and about 1.3 MB each.

## 0.31.0 — Property map
**Verified:** pytest 191 (new: map cleaning and limits, `map:` picture key), node 67 (new: the drawing fits its box and a dropped point maps back to the same plan position); live HA 2026.11.1 in desktop Chromium (1280 px and 420 px): the page opens from the menu, six-tile column and activity list are built from real entities, the automatic drawing shows the four rooms, edit mode shows the tray, a drag from the tray lands where it was dropped and is saved on the server and survives a reload, a tap opens the panel, a light switched on from the map changed state in HA, a plan picture uploaded under `map:none` is shown in the "Home plan" tab and a device was dropped on it, a non-administrator sees the map and pins but has no edit button and `infinitix/propmap/set` answers "unauthorized".
**Not verified:** real phones and the companion app (touch dragging, pinch), camera pins and live view (no camera in the test instance), rotating a camera, a blind moved from the map (the test blind is a static template), several floors with real floor data, a large home with many rooms, screen reader, a real photo or CAD plan.

## 0.30.1 — LANBON panels (L8, L10)
**Verified:** pytest 188 (new: LANBON state from config entries, no host or token in the answer), node 66; live HA 2026.11.1: the add-devices page shows the LANBON section ("not set up" state) and the status command answers; no page errors.
**Not verified:** a real LANBON panel or the LANBON integration itself; the entry list and the technician banner were not rendered with a real problem entry; the `/config/integrations/dashboard/add?domain=lanbon` link was not followed in Home Assistant's frontend; scenes and light-type cards from a real panel; reauthentication.

# INFINITIX Smart Home 0.2.0 – test report

Date: 2026-11-14. HA versions tested: **2026.2.3** (Python 3.13) and **2026.11.1** (Python 3.14, live instance only). Unit tests: 2026.2.3 and 2026.10.4.

# 0.3.0 – wizard reordered, pairing, media (2026-11-19)
New wizard order: 1 home name (+ language, screen type), 2 rooms (creating a room also creates a real HA area through
`config/area_registry/create`), 3 add Matter / Zigbee devices, 4 media players with network discovery, 5 scenarios with the
Hebrew date, then device review, cameras, customize, preview. The same pages (devices, media, scenarios, cameras) are in
the dashboard under Settings. The old "mode" and "welcome" steps were removed (mode defaults to automatic proposal).

**Verified**
- pytest on 2026.10.4: **37 passed** (+4: permit via fake `zha.permit` / `mqtt.publish`, topic/duration validation, foreign-flow
  refusal, admin-only commands).
- Live HA 2026.11.1 + Chromium: all 9 steps walked; a real HA area was created from step 2; pairing page reports that
  Matter/ZHA/MQTT are not set up (true on the test instance) and offers the HA setup link; media: Denon with an empty host
  runs HA's own network search (found nothing: no receiver in the sandbox) and shows the localized message; Samsung to a
  closed address returns HA's `cannot_connect`; foreign flow ids are refused; Hebrew date shown (9 Kislev 5787 on 19 Nov 2026,
  midnight-based); the new Settings buttons open the pages.

**Not verified (no hardware here)**
- Adding an actual Matter device (`matter/commission` is forwarded to HA as-is), actual ZHA joining (`zha.permit`) and
  Zigbee2MQTT joining (publishes `{"time": N}` to `<base>/bridge/request/permit_join`; unverified against a real Z2M).
- Adding a real TV / Denon receiver; follow-up steps (TV codes) are relayed generically; a step with fields the panel cannot
  render sends the user to HA's own screen. Network discovery depends on HA's own SSDP/zeroconf finding the device.
- "New devices" detection in the pairing page compares HA's device registry before/after (polled every 4 s).

## 0.30.0 – design templates, wide action buttons, personal look (2026-12-12)
**Verified**
- Unit tests: 187 passed (new: personal look values are clamped/defaulted), JS tests 66 passed.
- Live Home Assistant 2026.11.1 (desktop browser, 420px wide): Soft, Glass and Obsidian apply to the home page, to a room with a
  dimmable light and to a shutter; the design page lists the new templates, the look controls and a sample card.
**Not verified**
- Real phones/tablets and the HA companion app; the "Sending…" state was set in code but not seen on screen (HA answered first);
  the controls on the design page were rendered but not each saved and reloaded; high-contrast and large-controls look not reviewed
  visually; Zigbee/Z-Wave devices; ARIA and screen-reader behaviour of the new button.

## 0.29.2 — scenario catch-up after a restart, repository base, fixes

**Verified (pytest 185, node 66, ruff syntax check; real Home Assistant 2026.2.3 harness):**
- Catch-up: a scenario missed by less than 15 minutes runs once at Home Assistant start; older ones and runs already recorded are not repeated; integration reload does not catch up; same-minute conflicts run neither and say why; day, Shabbat and condition rules apply (Shabbat sensor missing = no run). Review fixes: one failing catch-up does not stop the others; refused catch-ups are audited as skips (tests added).
- Repository hygiene test: one version in VERSION, manifest, const.py and settings.js; JSON valid; he/en translations equal; no secrets in tracked files.
- Settings shows the backend version (panel config) with the file constant only as a demo fallback.

**Not verified:** Home Assistant 2026.11 with catch-up on a real restart; a device (Zigbee/Z-Wave) not yet connected when HA starts is recorded as failed and not retried; a Shabbat that ended during the missed minutes is judged by the sensor at start (it may run a scenario that Shabbat would have blocked, within the 15 minutes); `tests/legacy/` is not run; real phones.

## 0.29.1 — white strip, menu

**Verified (live HA, desktop browser at phone width):** the page behind the panel (html/body) is painted in the panel's background and restored when leaving; the "technician entry" item is gone from the menu (technician access stays in Settings → technician settings).

**Not verified:** the white strip on a real phone / HA companion app (depends on its safe-area handling; the fix paints html, body and theme-color, not the app's native status bar).

## 0.29.0 — technician dashboard, seven-stage wizard, property structure, picture icons

**Verified (pytest 157, node 61; live HA 2026.11.1 at phone width):**
- Technician settings open on a dashboard: hero with the property name, four numbers from the real config (devices, devices without a space, stages done/open), the wizard as the active task with progress, tool tiles; side menu: dashboard, wizard, properties & systems, technical tools, technician settings, exit. Existing panels were only regrouped (settings / tools / assets).
- Wizard shows a 7-stage "work process" stepper (name + description); the old 10 steps became 12 internal steps under the 7 stages; drafts from older versions restart at step 1 with their data kept.
- "Property structure" step: new/existing, name, private/business, 4 templates, floors → spaces → zones (add, duplicate, remove). Saving created floors and areas in Home Assistant's own registries, reused existing ones, and added them as rooms; the second save did not duplicate; a name already used on another floor becomes "Name (Floor)".
- Icons: every icon choice is a picture grid (personal spaces, wizard rooms, entity edit); no raw "mdi:" names remain in those screens.

**Not verified:** "edit existing property" beyond adding; business-specific templates (same four templates for both types); the technician dashboard on a real tablet; "hardware library" and "my tasks" from the prototype were not built (no data behind them); the zone = area named "Space · Zone" (HA has no sub-areas).

## 0.28.2 — default-dashboard option, show password, one "System" menu group

**Verified (pytest 157, node 58; live HA 2026.11.1):**
- Technician settings: button "יצירת לוח מחוונים INFINITIX PRO" creates a regular HA dashboard via HA's own `lovelace/dashboards/create` + `lovelace/config/save` (an iframe to /infinitix); it appears in HA's dashboard list and renders INFINITIX (screenshot checked, desktop browser at phone width).
- Menu: the duplicated "System" group is merged (settings + technician entry) — verified for an unlocked administrator.
- Show/hide password eye on technician login, set/change/remove, wizard and new-user password fields (code + syntax checked).

**Not verified:** that HA's "default dashboard" picker on a phone lists the new dashboard and opens it at start (HA companion app); the eye button in a real browser click; the locked-technician menu variant; the dashboard shows a nested HA header (iframe) — cosmetic.

## 0.28.1 — scenarios page for every user, icon grid

**Verified (pytest 157, node 58; live HA 2026.11.1 as a regular user):**
- "הוספת תרחישים אוטומטיים" (settings and scenarios tab) opens the technician's full scenarios page for a regular user; no technician password, no special permission.
- Server: `scenarios/list|save|run|add|ids` open to every signed-in user; a user changes, deletes and runs only scenarios they created (`owner`, server-side); technician scenarios are shown read-only and survive a tampered save; actions limited to devices HA lets the user control, no locks; the technician keeps full control.
- Personal space: visual icon grid (58 icons) instead of a drop-down; selection verified.

**Not verified:** timed triggers of user-owned scenarios on a real home; phones; the technician dashboard / 7-step wizard / property questionnaire (not built yet — spec to be approved).

## 0.28.0 – the Secretary screen redesigned ("היום שלי")

Built after the owner approved the mockup (https://claude.ai/artifact/CjJwi5HqshCz9D6ZWjaAD9). Decisions taken where the owner did not answer: bottom bar = Home, Systems, Spaces, Scenarios, Secretary, More (Security moves under Systems and the menu); no "load family sample" button; "Home today" and "Pickups and rides" are built from real device states and the existing pickup items.

**Verified (real Home Assistant 2026.11.1, phone width, Signature template)**
- Bottom bar shows the six buttons; the Secretary button opens "היום שלי": header with member drop-down, wall display toggle, "הוספה", search; smart request; day summary; four quick actions; today / tomorrow schedule; open tasks; assignments.
- Smart request: "מחר ב-17:00 תור לרופא; קניות: חלב, ביצים; תזכורת: להתקשר לסבתא מחר 09:30" produced three drafts, saved nothing until "אישור", then saved a doctor appointment, a reminder task and two shopping items (the test home has no shopping list, so they became tasks). The new items appear in tomorrow's schedule; search finds them.
- Wall display hides the add button, drafts and suggestions. The Home today tab reads real states; the Pickups tab lists the next 14 days. No page errors.
- Automated: node 58 passed (parser and signals tests added), pytest 157 passed.

**Not verified**
- Dictation (needs a browser with speech recognition; not available in the test browser).
- Shopping items going into a real Home Assistant shopping list (only the fallback to tasks ran).
- Real battery / door / unavailable suggestions on a real home (covered by unit tests with fake states only).
- Candle-lighting times were shown from a fixture sensor in the test home; a real Jewish Calendar integration was not tested.
- Per-member filtering with several real members, real phones, other templates, dark mode, the public demo (not republished: it has no secretary data).

**Known limits**
- The request parser is rule based: it understands day words, weekdays, dd/mm dates, times like 17:00 or "ב-17", and the words reminder / task / event / shopping. Anything else becomes a task or an event with the text as the title; the person always sees the draft first.

## 0.27.3 – scenarios without the technician login, Settings split in two

Replaces the personal "my automatic scenarios" setting of 0.27.2 (removed at the owner's request).

**Verified (real Home Assistant 2026.11.1, phone width, Signature template)**
- A normal user (dana) presses "הוספת תרחישים אוטומטיים" on the Scenarios screen and on User settings: no technician password; the dialog lists templates that fit her devices and 11 household scenarios were added on the server (manual ones on, timed ones off). A second press says nothing is left to add.
- New server commands `scenarios/ids` and `scenarios/add` (permission `scenes`; add only). pytest: a read-only user's scenarios are dropped when no device is controllable, locks are never accepted from a non-administrator, duplicates are skipped, edit / delete / full list stay technician-only, a user without the permission is refused.
- Settings now open on two cards: "הגדרות משתמש" (my spaces with device assignment including switches and cameras, automatic scenarios, design) and "הגדרות טכנאי" (everything that existed). A normal user sees the technician card disabled; an administrator with the lock open enters it.
- A user added a personal space with a device through User settings.
- pytest 157 passed, node 53 passed.

**Not verified**
- The technician card with a real technician password set and the lock closed (the test home has no password; the code asks for it through the existing login dialog and then opens the page).
- A scenario added by a user is checked against that user's rights only when it is added; it later runs on the server with the home's rights.
- Timed scenarios added by a normal user stay off until an administrator enables them.
- Real phones, other templates, dark mode.

**Notes**
- Personal spaces and scenarios are now allowed by default (`rooms`, `scenes`, and the member level); installs that already saved permission defaults keep their own values.

## 0.27.2 – automatic scenarios for users, extended user management

**Verified (real Home Assistant 2026.11.1, phone width, Signature template)**
- A normal user (dana) sees "הוספת תרחישים אוטומטיים" on the scenarios page without any technician password; the dialog lists scenarios built from the devices she sees (all lights off/on, open/close shutters); adding them saved four personal scenarios on the server and shows them as tiles. Locks and garage doors are never proposed.
- The administrator sees both buttons: the personal one and "תרחישי הבית (טכנאי)" (the household one, unchanged).
- User management (administrator, technician lock open): adding a user through Home Assistant's own `config/auth/create` + `config/auth_provider/homeassistant/create` (password under 8 characters is refused in the form; the new account really signs in through Home Assistant's login flow), applying a ready-made level (guest / member / extended member), deactivating and re-activating, deleting (the delete and administrator checkboxes are disabled for yourself and the owner). After a delete INFINITIX's own permission record and personal settings of that user are gone from storage.
- Automated: pytest 156 passed, node 56 passed.

**Not verified**
- Changing a user's administrator status and renaming through the UI (the same Home Assistant commands, but not clicked end to end); resetting another user's password (Home Assistant allows it only for the owner; not offered).
- Real phones / Companion, all five templates, dark mode.
- A non-administrator cannot reach these commands because Home Assistant refuses them; this was not re-tested with a hostile client.
- The new default `scenes: true` applies only to installs that never saved permission defaults; an install that saved them keeps its own value.

**Notes**
- Passwords go from the form straight to Home Assistant's websocket API; INFINITIX does not store or log them.
- Personal scenarios run with the user's own Home Assistant rights; they are not shared with the household.

## 0.27.1 – "Add automatic scenarios" button on the Scenarios screen

A button "Add automatic scenarios" at the top of the Scenarios screen opens the existing automatic-scenarios page (ready ideas, builder, one-click add). It is shown to administrators; if the technician lock is closed, tapping it asks for the technician password first (an administrator with a locked technician previously saw no button, because the screen only treats an unlocked technician as manager).

**Verified**: node tests 53 passed; real HA 2026.11.1 at phone width: the button opens the page for an unlocked administrator; with the lock simulated closed, it opens the technician login dialog; no page errors.
**Not verified**: the full flow after a real technician login (the dialog was only opened), real devices.

## 0.27.0 – systems, spaces, space drop-down, automatic scenarios

**Systems button**: a sixth button in the bottom bar (Home, Systems, Spaces, Scenarios, Security, More). The Systems screen shows tiles (lighting, shading, climate, power and energy, security and entry, media, sensors, plus the administrator's own) with the number of devices; a tile opens that system's devices. Every device belongs to one system: the one an administrator assigned, otherwise an automatic one from its card type and device class (scenes and scripts belong to none).
**Add / assign (administrator)**: in device management ("manage"), reachable from Settings and from the Systems screen: add, rename and delete own systems (name + optional emoji, up to 20), assign a system per device or in bulk. Deleting a system returns its devices to their automatic system. Saved through the existing configuration save (technician-gated); the server validates ids and drops an assignment to a system that does not exist.
**Spaces**: the "Rooms" button is now "Spaces" (button and page title).
**Space drop-down**: one choice (whole home, a floor when Home Assistant has floors, or one room) shared by Home, Spaces, Systems, a system, Scenarios (Home Assistant scenes and scripts only), Security and the camera center. On a room page it switches rooms. It replaces the floor chips. Not on Settings, More or Search.
**Scenarios**: the "new personal scenario" tile is removed (existing personal scenarios stay and still run). New "Add automatically" button (scenarios screen for administrators, and on the scenarios page in Settings): proposes ready scenarios from the templates that match the devices on the dashboard, with checkboxes. Scenarios with a time / sun / Shabbat trigger are added **turned off**; alert-only ones are offered only when a matching smoke / gas / leak sensor exists. Existing scenarios (same id or name) are never duplicated, and the existing list is read first, because the server replaces the whole list on save.

**Verified**
- pytest 154 passed (new: systems validation, assignment cleaning, limits); node tests 53 passed (new: automatic systems, assignment, space filter, drop-down, strings he/en/ru; the bottom-bar test now expects six buttons).
- Real HA 2026.11.1, administrator, phone width: six buttons in the bar; Systems tiles with counts; the auto-scenarios dialog listed 11 proposals and saved them (manual ones on, timed ones off); an own system was added, a shutter was assigned to it and the configuration was saved and read back from the server; the drop-down switched rooms on a room page and filtered systems; no page errors from this code.
- Demo (fixtures): all new screens render, no page errors.

**Not verified**
- Real phones, the Companion app, kiosk; all five design templates and dark mode on the new screens (checked Signature on a phone-sized browser).
- Floors: the test HA has none, so the floor part of the drop-down was only tested with fake data.
- The automatic scenarios were not run against real devices (a manual run would switch them).
- Home Assistant scenes/scripts are filtered by space, but the household scenarios (buttons) are not tied to a space and are not filtered.
- Hebrew grammar of counts is handled for one item only ("רכיב אחד"); two or more use "N רכיבים".

## 0.26.0 – camera center and energy center

**Camera center**: one screen with every camera on the dashboard, grouped by room and filtered by the floor selector, with a "refresh pictures" button; live video still opens with each camera's own button. It reuses the existing camera card, so no new Home Assistant calls and no new permissions. A shortcut appears in the menu and on the Security page only when cameras exist.
**Energy center**: reads Home Assistant sensors of type power, energy and battery (not disabled, not hidden by default). Power is sorted from highest, with bars; energy shows the sensor values; batteries are sorted lowest first and a battery at 20% or below is highlighted. Values update live. **No total is calculated** because sensors can overlap and a sum would mislead. A link to Home Assistant's own Energy dashboard appears only when that panel exists; costs and history stay there. With no such sensors an explanation is shown. The menu entry appears only when such sensors exist.

**Verified**
- pytest 153 passed (no backend change); node tests 46 passed (new: sorting, unit conversion, filtering, no total, empty state, strings in he/en/ru).
- Demo (fixtures with 10 new demo sensors): both screens render without page errors; screenshots checked (energy bars, low-battery highlight, camera card grouped by room, floor bar).

**Not verified**
- Not run on a real Home Assistant with real energy sensors (the test instance has none) or with real cameras beyond the demo placeholder image.
- Camera pictures do not auto-refresh; no motion alerts, recordings or multi-camera live view.
- The two screens in every design template, in dark mode and on real devices.
- Sensors reporting power in units other than W, kW, MW, mW (or energy other than Wh, kWh, MWh) are shown as raw values without a bar.

## 0.25.0 – secretary: family chat, calendar import/export, hand-over, holidays

**Family chat**: two chats (the household, the extended family). Participants are household members linked to Home Assistant users; only participants read or write. Messages are stored on the server (`.storage/infinitix.secretary`) and refresh every 15 s while the chat is open (no push). The administrator chooses participants and may add a WhatsApp group invite link (only `https://chat.whatsapp.com/<code>` is accepted; one link per chat) for talking between phones. The author deletes their own message. Message text is never written to the audit log.
**Calendar files (.ics)**: export of the dated items the person can see; import of simple events (title, date/time, place, note, daily/weekly/monthly/yearly repeat), added as new items, up to 500 at a time, 1 MB, visibility chosen at import. Complex repeats (every 2 weeks, several weekdays), cancelled events and events without a start are counted as skipped, never guessed. UTC times are converted to the home's time zone. A Hebrew-date repeat has no .ics equivalent: only its first date is exported.
**Hand-over of responsibility**: the person responsible for a ride or task, its owner or an administrator can pass it to another household member.
**Holidays**: Rosh Hashanah, Yom Kippur, Sukkot, Shemini Atzeret, Hanukkah, Tu BiShvat, Purim, Pesach, Shavuot, Tisha B'Av and Shabbat, computed from the Hebrew calendar (not stored), shown in the calendar. Days that move by rule (Independence Day, Memorial Day, Holocaust Day, Jerusalem Day) are not included.

**Verified**
- pytest 153 passed (new: chat visible only to participants, link rules, administrator who is not a participant sees no messages, deleting a person removes them from the chat, no message text in the audit log, import is owned/capped/cannot set id or owner, hand-over rules); node tests 42 passed (calendar file reading and writing round trip, UTC conversion, folded lines, skipped cases, Hebrew holidays incl. 29/30-day Kislev).
- Real HA 2026.11.1 with an administrator and a normal user: the non-participant is refused, a bad link is refused, the participant posts and reads, the administrator who is not in the chat sees no messages, the person responsible hands a ride over, a normal user imports an event.
- Demo (fixtures): chat send, .ics export download (5 events), import dialog and added event, holiday row in the calendar; no page errors.

**Not verified**
- Importing real files from Google Calendar / Outlook / Apple Calendar (only generated test files); time zones other than Asia/Jerusalem.
- Live message delivery between two real phones; no push notification of new messages.
- The new tabs and dialogs in every design template and on real devices.

## 0.24.0 – smart secretary, smart search, floor selector

**Smart secretary** (new screen, from the menu and a "my day" card on the home): my day (reminders, overdue, today, next 7 days, undated tasks), calendar with Hebrew dates and a pickups/rides filter, tasks, home planning (maintenance, warranties, contacts), the family (people, notices). Repeats: daily, weekly, monthly, yearly, yearly by Hebrew date. Reminders show in the app. Items have a visibility: whole family, selected family members, or private (the owner only; an administrator does not see another person's private item). Stored in INFINITIX's own file `.storage/infinitix.secretary`; nothing leaves the house. The audit log records that an item was saved/deleted and its kind and visibility, never the title or note. The existing shopping list is reused (chip "Shopping").
**Smart search** (magnifier in the top bar and the menu): devices, rooms, scenes, secretary items and screens, matched by every word in any order; it only navigates, it never sends a command.
**Floor selector**: chips on the home and rooms pages when two or more floors have rooms, from Home Assistant's floor registry (`infinitix/floors`, read-only).

No change to how INFINITIX talks to Home Assistant for devices; new websocket commands are `infinitix/secretary/*` (list, save, delete, done, member_save, member_delete) and `infinitix/floors`.

**Verified**
- pytest 151 passed (new: item cleaning, visibility, private items hidden from administrators, edit rights, per-day completion, audit holds no titles, audit/restart persistence, member management admin-only, floors command); node tests 39 passed (repeats incl. Hebrew date, my-day lists, reminders across midnight, month grid, search matching, floors, string parity he/en/ru).
- Real HA 2026.11.1 (admin and a normal user): an item added through the real UI modal appears in the list; a normal user sees the family item but not the administrator's private one, cannot edit an administrator's item and cannot add family members.
- Demo (fixtures): secretary tabs, calendar, search results and the floor bar rendered with no page errors.

**Not verified**
- Floors on real HA: the test HA has no floors, so the selector was only exercised with the demo fixture and unit tests.
- Real phones/tablets/kiosk; the new screens in all five design templates and dark mode (Edge got a few rules, the others were not reviewed).
- Push reminders: reminders are shown in the app only (no notification is sent while the app is closed).
- Not built from the prototype: chats, calendar import/export (.ics), transfer of responsibility between people, school/pickup conflict rules beyond a same-time warning, Jewish holiday dates.

## 0.23.1 – fifth design template "INFINITIX Edge"

Added to the design list (Design page, "my own look" selector, server whitelist): dark teal glass, glowing outlines, status band that glows with its verdict. Always dark. Applies to home, rooms and control cards. The four existing templates are unchanged; brand cyan, Rubik and the logo are unchanged.

**Verified**
- pytest 145 passed (new: Edge can be chosen, persists, and an unknown name is rejected); node tests 30 passed.
- Demo (fixtures): home on phone and desktop and the Design page rendered with `tpl-edge`, no page errors.

**Not verified**
- On the real running HA and on real phone/tablet/kiosk devices; the other pages (settings, alarm, music, shopping) were not reviewed in Edge, only home, rooms and the Design page.
- Contrast of every text colour in Edge against WCAG AA was not measured.

## 0.23.0 – dashboard redesign (home, rooms, control cards)

Status-first home: one sentence about the house ("הכול תקין" / "יש כמה דברים לבדוק" / "התראה בבית"), chips for alarm, locks, open doors, lights, climate, music and unavailable devices, updated live. Scenes as a swipeable rail on phones. Room tiles show the temperature large and what is on right now. Control cards: icon tile, name with state beneath, thick filled sliders, segmented HVAC/fan modes (up to 5 options; longer lists stay a select). No change to HA communication, permissions or data.

**Verified**
- pytest 144 passed; node tests 30 passed (new: string parity he/en/ru for the new keys).
- Real HA 2026.11.1: the panel loads, the band shows the verdict, the 5 room tiles and the real icons render on phone and desktop width. Only the two page errors that come from HA's own frontend appear.
- Demo (fixtures): phone light/dark and tablet screenshots checked.

**Not verified**
- Real phone, tablet, kiosk and companion app.
- Each of the four design templates after the change, RTL-only checks of the English/Russian layouts, and `prefers-reduced-motion` (written, not exercised).
- Control-card changes (segmented modes, slider fill) on a real climate entity: the live test HA has no climate device, so this was only covered by code review and the demo.

## 0.22.0 – audit log, lockout that survives a restart, attribution (2026-12-07)
Follows the independent audit in `reports/audit/` (S-01, S-02, S-05, U-01, L-03, L-06). Nothing else in the product changed.

**New: audit log** (`auditlog.py`, its own file `.storage/infinitix.audit`, newest 2,000 entries, no command to edit or clear it, visible only to an
administrator who passed the technician login, shown in Settings with filters, "more", and a CSV download that neutralises spreadsheet formulas).
It records: panel opened (once per 6 h per person), **new device signed in** (a new refresh token, checked once a minute), session ended, technician
login ok / wrong password / blocked / locked out / lock, technician password set / changed / removed / refused, **user created / removed / renamed /
administrator or active changed**, **long-lived token created / deleted**, **alarm armed / disarmed and lock locked / unlocked by a signed-in person**
(entity only, never the code), every administrator command that changes something (command name + entity / key / scenario id, never the payload;
the same change repeated within a minute is one line "x3"), dashboard scenario pressed, look of the house, pictures, alert dismissed, and attempts
by a non-administrator (denied).
**Limits, by design of Home Assistant:** a failed sign-in to an account is not visible to an integration; "who" created or changed a user is not
known (the event carries no actor); a login that re-uses an existing token (the phone app) is not a new sign-in. The log is not tamper-proof
against someone with access to the server's files.

**Changed:** the technician wrong-password counter and the 5-minute lockout are saved (`.storage/infinitix.techlock`), so a restart no longer resets
them. Phone microphone button and the image-edit button are 44 px (the small edit button on dense tiles keeps its look and gets a larger tap area).
A Home Assistant attribution / trademark line in Settings and `THIRD_PARTY_NOTICES.md` in the integration folder.
**Not changed on purpose:** any signed-in user can still choose the look of the house (a product decision recorded in the test suite); it is now logged.
Alert dismissal and shopping-alias learning stay open to every signed-in user; dismissal is logged.

**Verified:** pytest **144 passed** (+10: 9 audit, 1 lockout restart), node **29 passed** (+3), key parity he/en/ru for the new strings.
Live HA 2026.11.1: creating / renaming / promoting / deleting a user through HA's own API appears as four entries; a new sign-in (Dana, Admin) appears
within a minute; `alarm_disarm` with a code and `lock.unlock` through the WebSocket are logged without the code; the panel in Chromium shows the rows,
the "users" filter and the CSV download; the two page errors on load come from Home Assistant's own frontend (`frontend_latest/app.*.js`) and were there before.
**Not verified:** real phones and tablets, a real alarm / lock, an installation with many users, behaviour after months of use (rotation is unit-tested),
dark mode of the new panel.

## 0.21.4 – back to the HTTPS voice path (2026-12-07)
Owner decision: Roni should use the system's speech engine over a secure (HTTPS) connection, with OpenAI as the speech-to-text engine;
the owner handles the secure connection. The 0.21.3 browser fallback for a missing HTTPS connection is **removed**: on an `http://` page Roni
shows "this browser or connection does not support the microphone (HTTPS needed)" again. The older fallback is kept: if the pipeline has no
speech-to-text engine, the browser recogniser is used and Roni says so. The "no speech-to-text engine found" text in the voice settings now
explains how to get one.

**Facts about OpenAI speech-to-text (web search, not tested here):** Home Assistant's own OpenAI integration is a conversation agent; a
speech-to-text entity for OpenAI Whisper comes from a **community integration** (for example `openai_stt` or `ha-openai-whisper-stt-api`,
installed through HACS), or from a Wyoming OpenAI proxy. No code change in INFINITIX is needed: once such an `stt.*` entity exists it is listed
in the voice settings (Technician: voice assistant) and can be chosen, or used by "create a dedicated pipeline". Hebrew quality and
cost depend on the OpenAI model and were not tested. I did not install or test any of these components.

**Verified:** page without microphone access shows the HTTPS message and nothing else (Chromium, live HA); pytest 134, node 26, key parity.
**Not verified:** a real HTTPS install, a real OpenAI STT component, Hebrew speech through it.

## 0.21.3 – Roni microphone works without HTTPS (2026-12-07)
Owner's photo showed Roni's message "this browser or connection does not support the microphone (secure connection / HTTPS needed)".
Browsers only give `getUserMedia` to HTTPS pages (or localhost), so the Assist-pipeline path cannot start on an `http://192.168...`
address. Now, when the microphone cannot start for that reason (`mic_unsupported`), or the pipeline has no speech-to-text, Roni uses the
browser's own recogniser (`SpeechRecognition`, the same one the shopping-list microphone uses), then sends the text to the conversation
agent as usual. The window says why ("recognised by the browser because the connection is not secure"). If the browser has no recogniser
either, the original clear message is shown. A denied permission is still reported as denied. The technician's diagnostics log the
fallback (`stt-fallback-browser`, with the reason).

**Verified** (Chromium, live HA 2026.11.1): with `navigator.mediaDevices` removed (what an insecure page looks like) and a fake
`SpeechRecognition` that returns "מה השעה": the note appears while listening, the text is sent, Roni answers "9:31 …". pytest 134, node 26,
he / en / ru key parity.
**Not verified:** real Chrome / Android recognition on an `http://` address (it depends on the browser: Chrome asks for permission
each time on a non-secure page and needs Google's online service; Safari / iOS and some Android WebViews, including the companion app,
may have no `SpeechRecognition` at all, so there Roni still shows the "needs HTTPS" message). Hebrew accuracy of the browser recogniser.
A page opened through `http://` still cannot use the wake word or the system's own speech engine: that needs HTTPS.

## 0.21.2 – "Home Assistant" / "HA" replaced by INFINITIX in the user and technician UI (2026-12-07)
Owner request: the words Home Assistant / HA should read INFINITIX everywhere the user or technician sees text. Done in all three
languages (he / en / ru: the i18n files, about 330 strings), in the provider label of the voice settings, in the demo data and in the
server messages that reach the screen (lists, receipts, images, phone notifications, the default voice agent name). Sentences that
turned self-contradictory ("INFINITIX does not keep what is sent to INFINITIX") were reworded by hand (camera password, Halacha times,
technician-lock honesty note, voice entity exposure, list creation, alarm and music notes, notification services).

**Verified:** pytest 134 passed, node 26 passed, he / en / ru key parity, no "Home Assistant" or "HA" text left in the i18n files.
**Not changed on purpose:** code identifiers and service names (`homeassistant.turn_on`, `ha-icon`, `conversation.home_assistant`, the
`homeassistant.local` URL example), code comments and documentation, the word **Assist** (HA's voice feature) and **Music Assistant**
(a separate product), and the names of other Home Assistant products shown by Home Assistant itself.
**Things to review:** a few instructions now name INFINITIX where the real step happens in Home Assistant: "install the INFINITIX app on
your phone" (the phone app is still Home Assistant's companion app), "Open in INFINITIX" buttons that lead to Home Assistant's own screens,
and "reset from INFINITIX" for a forgotten technician password. Not screenshot-checked screen by screen.

## 0.21.1 – tablet and desktop navigation, microphone corner (2026-12-07)
From the owner's tablet photo: the Roni microphone sat at the bottom-left on tablets and desktops and got in the way, and tablets had
no bottom buttons. Now: **tablet** uses the same fixed bottom bar as the phone (Home, Rooms, Scenarios, Security, More; larger, centred;
the "hide navigation on tablet" option no longer hides it). **Desktop** shows the same five sections in the top bar instead of one tab per
room. The **microphone** is a round button in the top corner in every mode (the name pill is gone above 700 px, as on phones). Because the
panel sits beside Home Assistant's own sidebar, the button is offset by the panel's position (`--ix-vend`, updated on render and resize)
so it never lands on HA's sidebar. Kiosk / rail layout keeps its side rail.

**Verified** (Chromium against live HA 2026.11.1, admin): tablet 800x1280 – five bottom buttons, mic top corner; desktop 1400x900 – five
top-bar sections, mic at the panel corner (x=268, next to HA's 256 px sidebar), Scenarios highlights; phone unchanged. pytest 134, node 26.
**Not verified:** a real tablet or the companion app (the photo shows the old build); kiosk rail layout; dark mode; RTL vs LTR dock offset
checked in Hebrew only.

## 0.21.0 – fixed bottom navigation on phones (2026-12-07)
The phone bar is now five fixed buttons that never change with the number of rooms: **Home, Rooms, Scenarios, Security, More**.
Rooms: one screen with all room tiles (the last room you opened is outlined). Scenarios: home scenarios flagged by the admin,
your personal scenarios, and the Home Assistant scenes / scripts the admin put on the dashboard. Security: alarm, locks and
cameras that are on the dashboard. More: the former side menu (shopping, notifications, design, edit my home, language, device
type; for admins also management and settings). Tablet, desktop and kiosk navigation is unchanged.

**Verified**
- pytest **134 passed**; node tests **26 passed** (+2: which button is lit for which view; five buttons, exactly one current).
- he / en / ru key parity (7 new keys).
- Live HA 2026.11.1 + Chromium at 390 px, as admin and as the normal user dana: five buttons shown, each button opens its screen
  and is highlighted; a room opened from Rooms keeps Rooms highlighted; More lists the entries each role is allowed (dana sees no
  management entries). Screenshots of Rooms, Scenarios and More looked right.

**Not verified / limits**
- Home Assistant automations are **not** listed under Scenarios: INFINITIX never touches the user's own automations (existing
  design rule). Only INFINITIX scenarios, personal scenarios and HA scenes / scripts appear.
- Security screen with real alarm / lock / camera cards was not photographed (the test instance has none on the dashboard; only the
  empty state was seen).
- Real phone, dark mode and the Home Assistant companion app not tested here. Scenarios shows its title twice (page title + section title).
- On phones the side drawer button is gone (More replaces it).

## 0.20.0 – owner feedback: greeting name, glass weather, thin clock, quieter cards, 3D scenarios, voice button, navigation icons (2026-12-07)
**Built:** (1) greeting uses a first name: the user's own "name in the greeting" setting, else the Home Assistant *person* linked to the user
(usually written in Hebrew), else the user name; (2) weather pill is semi-transparent glass with a blur, white text over a picture;
(3) clock in Assistant ExtraLight (SIL OFL, bundled offline in `frontend/fonts`, digits only); (4) Signature cards: smaller radii
(8 / 12 / 16) and lighter shadows; (5) scenario buttons in two columns with a raised 3D look that presses down; (6) voice button: modern
microphone icon, a turquoise ring that turns while listening (static under reduced motion); (7) bottom navigation, menu button and picture
edit button use the same icon family (Material Design Icons) as the rest of the app instead of text glyphs.

**Verified**
- pytest 134 passed, Node 24 passed, i18n he / en / ru identical.
- Chromium at 390 px against Home Assistant 2026.11.1: navigation shows one icon family (home, bed, calendar, sofa), the microphone is a
  line icon in a dark button with a turquoise ring, the clock is thin, scenarios sit in two columns, no horizontal overflow.

**Not verified**
- The weather glass was not photographed (the test Home Assistant has no weather entity); only its CSS was written. The first-name lookup
  through the *person* entity was not run against a real person entity (the test users have none); it falls back to the user name.
- The ring animation while actually listening was not captured (needs a microphone); only its CSS exists.
- Not checked on the owner's phone: Rubik / Assistant rendering of Hebrew and Latin together, and icons for rooms with unusual `mdi:` names.

## 0.19.1 – microphone moved on phones (2026-12-07)
Reported by the owner from a real phone screenshot: the voice button sat on the bottom navigation and covered its buttons. On screens up to
700 px wide the microphone now sits in the top corner beside the logo (the name pill is hidden); the answer sheet opens below it.
Desktop and tablet widths are unchanged.
**Verified:** screenshot at 390 px in Chromium: the microphone is in the top corner and the whole bottom navigation is visible; no horizontal
overflow. pytest 134 passed, Node 24 passed (no logic changed). **Not verified:** on the owner's own phone (notch / safe-area values), and
the open answer sheet on a phone was not photographed.

## 0.19.0 – personal scenarios, drag-and-drop in edit mode, dark default pictures (2026-12-07)
**Built:** (1) personal scenarios: a user with the new permission `scenes` (default off) makes scenarios of "device + on / off / toggle /
open / close"; they appear next to the home scenario buttons and are run **by the user's own browser with the user's own Home Assistant
login**, so Home Assistant itself refuses anything that user may not control; locks, alarm panels and cameras cannot be added and the
server drops devices the user cannot control when saving. (2) Edit mode: drag a room tile onto another (the arrow buttons stay for
keyboard / touch). (3) Default illustrations use the dark style in dark mode.

**Verified**
- pytest **134 passed** (+1: personal scenarios need the permission and keep only devices the user may control; validation drops locks,
  alarms and bad actions). Node 24 passed. i18n he / en / ru identical.
- Real Home Assistant 2026.11.1 + Chromium: user "dana" (given `scenes`) creates "Night" with the Living dimmer set to *off*, the tile
  appears, one click runs it and the light's state in Home Assistant is **off**; drag-and-drop moved a room in edit mode; dark mode,
  tablet (820 px) and phone (390 px) screens render with no horizontal overflow.

**Not verified / limits**
- A personal scenario runs only while the user's browser is open and cannot be scheduled (no time / sunset triggers); that would need
  server-side execution under the user's rights and was deliberately not built.
- Restricted-policy users (not read-only, not admin) were not tested with scenarios beyond the server's `check_entity` filter.
- Climate / media / humidifier entities are allowed in scenarios with the generic turn on / off; their special services are not used.
- Still not built: gallery categories kids, parking, hallway, gym, storage, floors; licensed photographs; real tablet / kiosk / camera / climate / alarm hardware checks (to be done by the owner).

## 0.18.0 – INFINITIX Signature, phase 5: shared look for the everyday screens (2026-12-07)
**Built (CSS only, Signature template only):** the shared components every secondary screen uses now follow the Signature language: bold
page titles, pill buttons with a cyan gradient on the primary action, gradient chips, soft focus ring on inputs, scenario-idea tiles with
an icon badge, list rows and home scenario buttons with rounded surfaces, lift on hover (not under reduced motion), rounded modals and
toasts. Because the components are shared this reaches shopping, notifications, scenarios, settings, voice and the wizard pages. No
markup, logic or Home Assistant call changed.

**Verified**
- pytest 133 passed, Node 24 passed (no code changed). Real Home Assistant 2026.11.1 + Chromium, Signature template: screenshots of the
  scenarios screen (ideas tiles with icon badges, gradient surfaces) and the shopping screen render correctly.

**Not verified / not done**
- Screens were not individually redesigned (layout is unchanged); only the shared components changed. Notifications, settings, wizard,
  technician screens and the scenario editor were not individually re-photographed in this release.
- Dark mode, tablet / kiosk, touch devices not re-photographed. Still not built: user-created scenarios, drag-and-drop.

## 0.17.0 – INFINITIX Signature, phase 4: "Design and personalisation" hub (2026-12-07)
**Built:** the design page became one hub, reachable from the menu and from Settings: home template; "only for me" (own template,
animations on / off, compact view, edit mode, reset of all personal settings; personal rooms are kept on reset); pictures (home banner,
opening screen, and a list of every room and scenario with its picture and a change button). New personal setting `compact`.

**Verified**
- pytest: 133 passed (validation test extended for `compact`). Node tests 24 passed. i18n he / en / ru identical.
- Real Home Assistant 2026.11.1 + Chromium: administrator sees the hub with 4 picture rows and the personal controls; user "dana" sees the
  personal controls and no picture section (no `design` permission); compact view switches on, "reset all" switches it off after a
  confirmation, and it persists across a page reload.

**Not verified / limits**
- Technician *defaults* vs user adjustments are limited to: the home template is the default, a user's own choice overrides it. There is no
  separate technician-only default for animations or compact view.
- Gallery management is the picker inside the picture editor (6 styles x 12 kinds, original illustrations); there is no separate
  upload library, and no licensed photographs yet.
- Kiosk option, card-size choice for all cards, dark mode, tablet and touch were not covered or re-photographed.
- Still not built: restyle of the remaining screens, user-created scenarios, drag-and-drop.

## 0.16.0 – INFINITIX Signature, phase 3: device cards that show their state (2026-12-07)
**Built (Signature template only; other templates unchanged):** every card now carries its level and mode (`--lvl`, `data-mode`) and
the Signature style draws them: light = warm glow and amber bulb that follow the brightness; shutters = slats lowering over the card with
the position; climate = warm / cool tint by what it is doing, large round-button temperature stepper; alarm = coloured edge for
disarmed / armed / triggered (pulses unless reduced motion); camera = rounded picture; music = soft lift while playing. Room banner back
button made visible on the picture. No device logic or Home Assistant call changed.

**Verified**
- Node tests: **24 passed** (+4 on the level / mode values for light, cover, climate, alarm, media, unavailable). pytest: 133 passed (unchanged).
- Real Home Assistant 2026.11.1 + Chromium, Signature template: a dimmer at 47 % shows the amber glow and bulb (`--lvl:47`), a closed
  shutter shows the lowered slats (`--lvl:0`); sensors and switches render as before; no console error from INFINITIX.

**Not verified**
- The test Home Assistant has no climate, alarm panel, camera or media player, so their **styling was not seen on screen**; only the
  values it depends on are unit-tested. Please check them on a real installation.
- Dark mode, tablet / kiosk and touch were not re-photographed.
- Still not built: the settings category "Design and personalisation", restyle of the remaining screens, user-created scenarios, drag-and-drop.

## 0.15.0 – INFINITIX Signature, phase 2: opening screen, home banner, personal edit mode and personal rooms (2026-12-07)
**Built:** opening screen (once per browser session, real brand logo over an optional picture, no animation under reduced motion);
home banner picture (`home:main`) and opening-screen picture (`home:splash`), both changed with the same picture editor; per-user
settings stored on the server by Home Assistant user id (template, animations on/off, order / hidden / size / names of rooms,
personal rooms); edit mode on the home screen; permissions `layout` (default on) and `rooms` (default off); personal rooms hold only
devices the technician exposed AND the user may read.

**Verified**
- pytest: **133 passed** (+2: validation of junk / duplicates / limits; privacy between users, permission refusals, administrator
  `save_config` does not wipe anybody's settings, `get_config` carries nobody's settings). Node tests 20 passed; i18n he / en / ru identical.
- Real Home Assistant 2026.11.1 + Chromium: opening screen shows the real logo and disappears by itself; banner shows with edit button;
  user "dana": edit mode moves, hides (dimmed in edit mode), resizes and renames rooms; the administrator's screen stays unchanged;
  settings survive a page reload; without `rooms` there is no "add room" tile; after the administrator grants `rooms`, dana creates a
  personal room with two of the 12 devices offered and its page shows exactly those 2 cards.

**Not verified / limits**
- **Scenario creation by normal users is NOT in this release.** Scenarios are a home-wide list that runs actions with the system's
  rights, so letting any user create them would need running them with that user's own Home Assistant permissions. That needs its own design.
- Entity filtering for a user with a *restricted* Home Assistant policy (not read-only) was not tested; the server uses Home Assistant's
  own `check_entity` for it.
- Personal arrangement covers rooms (order, hide, size, name, personal rooms). Cards inside a room, favourites and the other screens
  are not yet rearrangeable; drag-and-drop is not implemented (move buttons are used), nor is the technician's default-vs-user split of
  the design settings category.
- Dark mode, tablet / kiosk and real touch devices were not re-photographed; phone camera not tried.

## 0.14.0 – INFINITIX Signature, phase 1: pictures for rooms and scenarios (2026-12-06)
Scope of this release (phase 1 of the approved Signature brief): server-side pictures per room / scenario / home, built-in INFINITIX
gallery, picture editor, room tiles + room header + scenario buttons with pictures. **Not in this release:** splash screen, hero banner
picture, edit mode (drag / resize / hide), redesign of device cards (light, shutters, AC, alarm, cameras, music), the settings category
"Design and personalisation", restyle of the remaining screens, the other gallery categories (kids, parking, hallway, gym, storage, floors).

**Verified**
- pytest (HA 2026.x test harness): **131 passed** (+5: image processing / resize / thumbnail / garbage refused, key + scene + parameter
  validation, upload permission 403 for a normal user, serving + cache header, replace and clear delete the old files, traversal / bad
  names refused, `save_config` cannot wipe pictures, 415 / 400 / 422 / 413 for bad type / key / content / size, subscription event).
  Node parser tests: 20 passed. i18n he / en / ru key sets identical.
- Real Home Assistant 2026.11.1 + Chromium (Playwright): administrator picks a gallery style and zoom, saves; uploads a 3000x2000 JPEG
  (stored as 1920 px WebP + 480 px thumbnail); tiles show the thumbnail (naturalWidth 480), the room header shows the full image
  (1920); user "dana" (no `design` permission) sees every picture, has no edit buttons, and her upload is answered 403; an
  unauthenticated request for a picture is 401. Pictures and files survived a Home Assistant restart. A change made by the
  administrator appeared in dana's already-open page within about 2.5 s without reload (event subscription).
- No request to any host except Home Assistant itself came from INFINITIX code (the one external URL in the log is Home Assistant's own
  frontend source-map reference).

**Not verified / limits**
- No licensed photographs: the gallery holds original illustrations (6 styles x 12 kinds) drawn by code. Licensed photos can be added later.
- HEIC: Home Assistant ships Pillow without HEIC support, so the server answers 422 with a clear message; the browser cannot preview HEIC.
- Camera capture depends on the browser / phone (the file input uses `capture`); not tried on a real phone.
- Dark mode, tablet / kiosk layouts and the other templates with pictures were not re-photographed; real tablet performance not measured.
- New permission `design` (default off for normal users; administrators always) is enforced on the server for upload, gallery choice,
  adjustment and removal.

## 0.13.1 – named templates + INFINITIX Signature (2026-12-06)
Templates now have brand names: **INFINITIX Core** (was Classic), **Midnight** (Night), **Atelier** (Hotel minimal) and the new **Signature**.
Stored values stay `classic|night|hotel|signature`, so nothing saved earlier changes meaning.
Signature = the premium look from the SIGNATURE brief that can be done as a skin: Bento cards with layered depth and soft cyan-tinted gradients,
larger rounded corners, a light radial glow behind the page, a frosted top bar with the word SIGNATURE next to the logo, gentle card lift on hover
(only when the device has hover and the user has not asked for reduced motion). Brand cyan, navy and the typeface are unchanged.

**Verified (real Home Assistant 2026.11.1, real panel)**: Signature can be chosen, is applied at load from the stored value, shows on desktop and phone
(screenshots checked, RTL intact); pytest **126 passed** (signature accepted, unknown values still rejected); i18n he/en/ru parity.
Bug found: the first build stored the choice but never applied the class - caught by the browser check, fixed.

**NOT part of this release (from the SIGNATURE brief; needs the prototype -> approval stage first)**: splash screen, hero banner with a house photo,
photo room cards, the built-in INFINITIX Gallery (needs licensed or generated images - none exist yet), photo upload/crop/brightness editor, room open/close
shared-element animation, redesigned device cards (shutter/AC/alarm/camera/music), dashboard Edit Mode with drag and resize, "עיצוב והתאמה אישית" settings category.
Not screenshotted: tablet and kiosk in Signature, dark mode of Signature.

## 0.13.0 – design templates (2026-12-06)
Three household-wide looks: **INFINITIX Classic**, **Night**, **Hotel minimal**. A template changes only surfaces, corner radius, spacing and depth;
the INFINITIX logo, the cyan brand accent, the navy base and the Rubik typeface are the same in every template. The choice is stored once for the whole
home (`template` in the integration's storage), so every device shows the same look. Any signed-in user and the technician can change it
(menu -> Design, `infinitix/template/set`); the technician's "save config" cannot overwrite it.

**Verified on a real Home Assistant 2026.11.1 (real panel, Chromium)**
- Administrator and regular user (dana) both see the Design page (3 templates), choose a template, and the look changes at once.
- The choice survives a page reload; the Night template adds `dark`, Hotel and Classic do not; computed background colours matched the template (#01040f / #ffffff / #f4f7f8).
- Screenshots of Night, Hotel (settings page and the real dashboard) checked: logo and cyan accent unchanged, RTL intact.
- pytest **126 passed** (new: default, change by a normal user, persistence, `save_config` cannot change it, unknown values rejected); i18n he/en/ru parity; demo supports the new call.
- Bug found while testing: the new text keys collided with existing scenario-template keys (`tpl_night` = "לילה טוב"); renamed to `dz_*`.

**Not verified / limits**
- Phone, tablet and kiosk layouts of Hotel and Night were not screenshotted this round (desktop width only); the templates use the same tokens as the verified layouts.
- Night is always dark, even when the display mode is "light" (stated in the UI).
- Choosing a custom brand colour per customer, or adding a customer logo, is intentionally not offered (decision: INFINITIX logo only).
- Contrast of every card type in Hotel/Night was checked visually on the home page only, not with an automated contrast audit.

## 0.12.0 – INFINITIX Voice (2026-12-06)
Dashboard voice assistant (mic button, name, availability dot, listening / thinking / answer / error states), technician settings
"עוזר קולי", provider fallback chain, exposure and confirmation rules, voice shopping, diagnostics. Test instance: real Home Assistant
**2026.11.1** (Python 3.14), real panel in Chromium with a fake microphone; unit tests on 2026.10.4.

**Verified on a real Home Assistant (through the real panel, not mocks of the panel)**
- Settings (technician): sections render; name "רוני" saved; dashboard shows "דבר עם רוני" and the name change applies after save without a reload.
- Assist pipeline discovery and creation: "INFINITIX PRO (רוני)" was created through `assist_pipeline/pipeline/create`; its real ID is stored and selected.
- Audio path: browser mic -> 16 kHz PCM -> `assist_pipeline/run` binary frames -> STT stage -> text -> command -> reply -> TTS audio played. The STT/TTS engines were
  **test engines** (they confirm bytes received at 16 kHz and return fixed text / silent audio). Recognition quality and voice quality are NOT tested.
- Hebrew and English commands through HA's own Assist agent (`conversation.home_assistant`): "מה השעה" / "what time is it" answered; a light turned on.
- Entity permission: a switch hidden from Assist was refused by HA ("not aware of any device") and its state did not change; it is not reported as success.
- Confirmation rule (cover = confirm): "open the Bedroom shutter" asks first; "No" cancels with no action; "Yes" runs the command (HA answered "Opening").
  The test cover is a template stub without an open action, so its state does not change - only HA's reply is evidence it ran.
  Bug found and fixed here: the pre-check used a different language than the command, so English sentences were never recognised and the rule was skipped (regression test added).
- Fallback chain: primary agent that does not exist -> native Assist answers, flagged `fell_back`; with native fallback off -> clear `all_agents_failed` error.
- Shopping by voice: "רוני תוסיף עגבניות מלפפונים לרשימת הקניות" -> exactly 2 items in the default `todo.*` list; "גבינה צהובה" -> 1 item;
  repeating the request answers "already on the list" (no duplicates).
- Wake word without a model: status "בהכנה" and the message "יש ליצור ולהתקין מודל מילת השכמה עבור הביטוי שנבחר."; with "wake only" the mic button stays available with a notice.
- Full test button: mic, speech-to-text, agent reply, harmless test-entity permission, speech playback passed; wake word reported "לא הוגדר".
- Regular user (dana): sees the dock; every technician endpoint (discover, entities, expose, set, assign, test_entity, diag) returns unauthorized; `voice/get` returns no config; with the `voice` permission off the command is refused.
- Layout: phone 390, tablet 820, desktop 1440, kiosk 1920 - RTL, sheet inside the viewport (screenshots checked).
- pytest **124 passed**; node parser tests 20 passed; i18n he/en/ru key parity checked; demo runs for admin and member without console errors.

**NOT verified (needs the customer's real setup)**
- OpenAI / Gemini conversation agents, Whisper/Piper or any real STT/TTS engine, real speech recognition quality in Hebrew, real voices.
- Real voice satellites (discovery, pipeline assignment, wake-word counters) - no satellite existed; assignment code is covered by unit tests only.
- A real phone microphone and the HTTPS requirement for microphone access outside localhost.
- A trained Hebrew wake-word model (openWakeWord / microWakeWord).

**Known limits (by design, stated in the UI)**
- No wake word in the browser; wake-word modes need an engine-side model installed in Home Assistant. Typing a phrase does not create a model.
- A free-form AI agent cannot be stopped mid-way: confirmation is enforced for sentences HA's Assist recognises and for shopping. To keep an AI away from an entity, hide it from exposure.
- Home Assistant exposes lights and similar entities to Assist by default; the UI shows the effective permission before saving.
- Wake-word hit/miss counters are not connected (shown only when a satellite reports them).
- No PINs, codes or API keys are sent to an AI provider or stored in this integration; AI credentials are entered only in Home Assistant's own integration flow.

## 0.11.0 (2026-12-06) – normal users can scan receipts, user permissions, voice command, money hidden from normal users
**Root cause of "no receipt scanning" (my regression, found by re-reading the code):** since 0.9.7 the receipt status and scan commands required administrator **and** the technician login, and Home Assistant's own media upload (`/api/media_source/local_source/upload`) is administrator-only. So a normal user could never scan, and an administrator with a technician password set (locked) saw "no AI Task" even when AI Task was configured.
- **Scan for normal users:** new view `POST /api/infinitix/receipt/scan` (`receipt_view.py`). Any signed-in user with the `scan` permission sends the photo to INFINITIX; the server writes a temporary file in HA's media folder, lets the configured AI Task read it, **deletes the file**, and returns the proposed lines. Limits: 12 MB, JPEG/PNG/WebP/HEIC, two scans at a time. `receipt/status` and `prices/set_many` need only the `scan` permission, not admin/technician.
- **User permissions** (`permissions.py`, Settings → System Settings → "הרשאות משתמשים"): per HA user and a default for normal users: `scan` (default on), `finance` = prices, budget, estimate, monthly spend, receipt history (default **off**), `voice` (default on). Administrators always have all. Enforced on the server: `get_config` omits prices/purchases/budget, `prices/list` and `purchases/list` return empty with `hidden: true`, `prices/set` is refused, the UI hides the same things.
- **Voice command on the main dashboard:** Settings → "פקודה קולית": on/off and the HA conversation agent (Assist or e.g. OpenAI). A floating 🎤 button on the home screen opens a box; speech uses the browser's recogniser (he/en/ru), typing is the fallback; the text goes to HA `conversation/process` as the signed-in user.
- **Demo:** the banner now says explicitly that devices, lists, past purchases, suggestions (the "eggs" example) and photo reading are all simulated; the real installation starts empty (suggestions appear only after enough saved receipts).

**Verified on a REAL Home Assistant 2026.11.1** (real INFINITIX panel in Chromium, plus HTTP/websocket calls):
1. HA's own media upload as the normal user `dana`: **401**. INFINITIX scan as `dana`: **200**; without a token: 401.
2. As `dana` in the panel: scan buttons visible; photo -> review screen with the receipt lines -> added to the default list (low-confidence line stayed unselected by design); the temporary file is gone afterwards (media folder empty).
3. As `dana`: no price buttons, no estimate/budget, no receipt-history entry; `purchases/list` returns `hidden`.
4. As admin: user table lists Dana; granting "finance" is saved and shown; reset restores the default; `dana` cannot call `permissions/set` or `voice/set` (unauthorized).
5. Voice: enabling the setting; the dashboard command "מה השעה" is answered by HA's own Assist agent in Hebrew; as `dana` too.
6. pytest: **115 passed** (+6 in `tests/test_permissions.py` incl. the upload view with a fake AI service and a non-admin client; older tests updated for the new policy).

**Limits – read before relying on it**
- **The AI answer in the real-HA scan test was simulated:** the test instance has only a throwaway test "AI Task" entity that returns fixed lines and does not look at the image. Real recognition quality depends on your AI provider/model and was NOT tested.
- OpenAI as the conversation agent was NOT tested (no key here); only HA's built-in Assist agent was. The agent list comes from HA, so an installed OpenAI agent should appear, but this is unverified.
- Browser speech recognition depends on the browser (Chrome/Edge yes; Firefox and some in-app webviews no -> typing fallback). Not tested on a phone.
- Permissions govern INFINITIX only. They do not stop a user from reading HA's to-do list or talking to Assist directly in Home Assistant itself (that is HA's own permission system).
- "פינוח" in your message was read as the money information in the shopping list (prices, budget, spending); it is hidden from normal users by default and can be granted per user. If you meant something else, tell me.

## 0.10.1 (2026-12-05) – Shopping Lists settings (Home Assistant `todo.*` as the source of truth)
Settings → System Settings → Shopping Lists (admin + technician unlock). Backend `lists.py`, websocket `infinitix/lists/*`, frontend `lists.js`.
- Discover existing `todo.*` lists, connect/disconnect (app-only: the HA list and its items are never touched), default list, create a real **Local To-do** list through HA's own `local_todo` config flow, rename, reconnect when an entity cannot be resolved. References are stored by **entity-registry id** (plus the last entity id) so renames/entity-id changes survive.
- Entry flows (manual, Hebrew voice/text, photo/gallery/receipt) write to the selected list; the review screen has a target-list selector preselected to the default; partial batch failure reports added vs failed and retries only the failed items; items are refreshed from HA via `todo/item/subscribe` (also same-count edits).
- Not changed: the Hebrew parser, receipt history, voice/AI-Task setup. Members can read the list overview but every mutation is admin + technician only.

**Verified on a REAL Home Assistant 2026.11.1 instance** (live, through the real INFINITIX panel in Chromium, plus websocket calls):
1. Created "קניות לשבת" in the UI -> HA created `todo.qnyvt_lshbt`; friendly name in HA = "קניות לשבת"; it appears in INFINITIX and in HA's own to-do entities.
2. Made it the default; dictated text "עגבניות מלפפונים" through smart text -> **exactly two items** (עגבניות, מלפפונים) in HA (`todo.get_items`) and in the INFINITIX list.
3. Created a second list, chose it in the review target selector, added items -> they landed only in that list; the default list was untouched.
4. Renamed that list from settings -> HA friendly name changed, items identical in both interfaces; INFINITIX switcher/title show the new name.
5. Edit made outside the app (HA `todo.update_item` rename, same item count) -> INFINITIX updated within ~2.5 s.
6. Non-admin HA user `dana`: `lists/get` works; create / set_default / rename / disconnect -> `unauthorized`.
7. Deleting the default list's config entry -> overview reports `unavailable`; reconnect to another list works. This found a bug (reconnecting onto an already connected list produced a duplicate); fixed and re-verified live.
8. pytest: **109 passed** (+9 in `tests/test_shopping_lists.py`, +19 node parser tests inside pytest). Unit tests ran on the installed test HA version only.

**NOT verified (needs testing on your system)**
- Importing from a photo with a real AI model: the test instance has no AI Task entity, so the *photo recognition* itself was not run; the shared review/target-list/partial-failure code path was exercised with typed text and with the demo harness (mocked AI) only. Receipt/camera scanning shows only to admins and only when HA has an `ai_task` entity (HA 2025.8+); otherwise the button explains why.
- Real phone camera/microphone, other HA versions, HA instances where `local_todo` is not installed (the app then reports the flow error; the native-flow fallback is untested), multi-user simultaneous editing.
- Browser console on the live HA shows two errors from HA's own bundle (`frontend_latest/app.*.js`), not from INFINITIX.

## 0.10.0 (2026-12-05) – smart Hebrew entry (voice / text) and image import for the shopping list
Built on the existing to-do list. All recognised input (voice, "smart parse" of typed text, photos) becomes a list of *proposed items* (name, quantity, unit, category, source,
confidence, original text, requires-review) that is validated and shown in one review screen; **nothing is saved before the user confirms**. Uncertain items start unselected.
1. **Hebrew parser** (`frontend/js/shoptext.js`, no commas needed): normalisation (punctuation, bullets, numbering, niqqud), removal of command words (תוסיף, לרשימה, אני צריך, וגם ...),
   **longest-match** product detection (learned aliases → household products from the list/prices/receipts → ~230 built-in Israeli supermarket products, so "גבינה צהובה", "נייר טואלט",
   "חלב ללא לקטוז", "אבקת כביסה", "שמן זית", "קולה זירו" stay whole), modifiers (ללא X, בטעם X, adjectives), Hebrew number words and digits (אחד…עשר, חצי, רבע, זוג), units (קילו/ק״ג, גרם,
   ליטר, מ״ל, בקבוק, קופסה, חבילה, שקית, תבנית, מארז, שישייה, יחידה) normalised to internal keys, a glued conjunction ("וקילו", "ומים") as a boundary, repeated products merged and flagged,
   and a **focused question with both readings** for known ambiguous pairs (e.g. "חלב שקדים": one product or two).
2. **Review screen**: per item edit name / quantity / unit, delete, split into words, merge with the next, add a missing item, select all / clear, "add selected"; confidence shown as text + dots
   (high / worth checking / needs confirmation), not colour only. Quantity and unit are kept in the to-do summary as "חלב (2 בקבוקים)"; prices and sections ignore the bracket.
3. **Learning**: merging two words, answering "one product", or renaming a recognised item stores an alias (heard → canonical name) per household (`shopping_aliases`, any signed-in user can teach,
   administrators can delete; an administrator saving settings does not wipe them). Used by the next dictation / photo.
4. **Image import** ("סריקה מתמונה": photograph a receipt / photograph a list / choose from gallery): the photo goes through Home Assistant's AI Task (same mechanism as before, **administrators only** because of the
   upload endpoint), the AI first classifies it (receipt / printed list / handwritten list / screenshot / unknown) and returns lines with quantity, unit, price, store, date, total and its own confidence;
   the original image is shown beside the lines; for a receipt there is also "save in purchase history"; the uploaded photo is deleted from the server after reading.
5. Voice: the browser's speech recognition feeds the same parser (in Chrome the audio is processed by Google; the app does not keep any recording).

**Verified:** pytest **100 passed** (+3 shopping import: alias validation/dedupe, AI-output cleaning incl. confidence clamping, learn open to members / forget admin-only / settings save keeps aliases) and
**19 Node tests of the Hebrew parser** run inside pytest (all sentences from the brief: עגבניות מלפפונים; גבינה צהובה נייר טואלט חלב; שני בקבוקי חלב וקילו עגבניות; חלב ללא לקטוז לחם מלא ביצים;
קולה זירו שלושה בקבוקים ומים שישייה; the long natural sentence; ambiguity; aliases; repeats; punctuation-free input; numbered/checkbox lists; low-confidence garbage). Demo harness in Chromium:
typed sentence → review → answer the "חלב שקדים" question → add → items appear with quantities; alias learned; photo flow with a mocked AI result shows type, original image and high / medium / low rows; no console errors.
**Not verified (be careful):** real speech recognition (needs a microphone), a real AI Task on a real photo (the demo uses an invented answer, so reading quality of receipts, printed and especially
handwritten lists is unknown), HEIC photos from iPhones, camera capture on real phones, accuracy of the dictionary on real kitchens (the built-in list is a starting point and grows through learning).
**Not built:** barcode scanning (needs a product database; the button is deliberately absent), "play back the recording" (no audio is retained), automatic-confirmation mode, own OCR/on-device recognition,
image import for non-administrators.

## 0.9.9 (2026-12-05) – smart shopping additions, Home Assistant menu entry removed
1. The "Open the Home Assistant menu" entry is gone from the ☰ drawer.
2. **Shopping list, step 1 of the "smart shopping" brief** (built on Home Assistant's own to-do list; the brief's full module was NOT built, see below):
   progress bar and "bought X of Y"; **estimated basket** from last known prices (items without a price are counted and named as excluded); optional **budget**
   (administrator sets it, stored in the shopping settings, validated 0 < x ≤ 1,000,000) with a bar, a warning text and a striped bar when exceeded (not colour only);
   **suggestions with the reason** ("bought on 3 receipts, about every 14 days, last 28 days ago"; only products bought on ≥ 3 different days, computed in the browser from scanned receipts);
   **this month's spending by section** (guessed from product names); **Shopping Mode** (full-screen, big targets, grouped by section, progress, undo of the last ticks, screen kept awake
   where the browser supports it); **voice input** (browser speech recognition; in Chrome the audio is processed by Google, not locally); bought items in a collapsible section;
   **home-page widget** (items left, last three added, progress %, estimate, quick-add, open list).
3. The home-page shopping shortcut button was replaced by this widget.

**Verified:** pytest **96 passed** (+7: budget validation); demo harness in Chromium: widget quick-add with Enter, suggestion shown and added, budget set → over-budget warning, Shopping Mode tick + undo + exit, Home Assistant drawer entry absent, no console errors.
**Not verified:** voice input (needs a real microphone and browser), screen wake lock on a real phone, widget and mode on a running Home Assistant.
**Not built from the brief (needs a different architecture, not an extension):** own database with households/roles/stores/product aliases, quantities/units/priority/images/notes per item, barcode scanning,
offline queue with conflict handling, location-based and quiet-hours notifications, monthly-budget notifications, webhook API, a "list completed" event and a remaining-items sensor
(Home Assistant's to-do entity already exposes the number of open items as its state), receipt review with confidence levels and merge/ignore controls (the existing review screen remains).

## 0.9.8 (2026-12-05) – floating "on now" window, system log, "Technician admin" label
1. The ☰ entry that opened Home Assistant's admin is now called **"Technician admin"** (shown only after technician login; it still opens Home Assistant's /config).
2. **"Now at home" card is tappable** and opens a floating window with only the devices that are on, each with its normal controls (toggle, brightness, A/C, covers ...),
   grouped by room. Something switched off stays until the window is reopened (no jumping under the finger); something newly switched on appears at once. Esc / ✕ / tap outside closes.
3. **System log** (card under "now at home", opens a floating window): the last 24 h of what happened at home, e.g. "Kitchen lights turned off · Kitchen", by day, with filters
   (lights, A/C, security, media, shutters). It reads Home Assistant's own logbook through `logbook/get_events` (restricted to entities on the dashboard); INFINITIX stores nothing.
   If the Logbook / recorder component is off, the window says so instead of showing an empty list.

**Verified:** demo harness in Chromium (window opens from the card, 7 control cards, Esc closes also after a re-render, log shows 9 rows with day headers, filter works, no console errors);
the `logbook/get_events` command name and parameters read from the installed Home Assistant 2026.11.1 source.
**Not verified:** the log against a real Home Assistant recorder (the demo uses invented events, so the wording of real state changes, e.g. alarm states, is untested); controls inside the window on a real tablet.

## 0.9.7 (2026-12-05) – desktop layout, technician login, "now at home"
1. **Desktop layout fixed.** The 0.9.6 rule that forced one grid size on every screen is gone. On desktop and wide tablets the home page is now two
   columns: a side column (now at home, quick scenarios, shortcuts, music) and the main column (rooms, favorites, scenes); on a phone it stays one
   column. The unstyled "change" button of the music card is now a proper button.
2. **Technician login replaces "exit to management".** The administrator creates a technician password in the setup wizard (step 1, optional) or in
   Settings → System (create / change / remove). With a password set, every management screen and every management API call stays closed until the
   administrator signs in via ☰ → "Technician login"; the unlock lasts 30 minutes of activity; ☰ → "Leave technician mode" locks again; "Home Assistant
   admin" (the old exit) is shown only after login. Regular users never see any of it. The password is stored only as a salted PBKDF2-SHA256 hash
   (260k iterations), never returned to the browser, never put into the wizard draft or config; 5 wrong attempts lock logins for 5 minutes; changing
   or removing needs the current password; minimum 6 characters. Storage v11 gains `technician` (additive).
   **Limit, stated plainly:** this is a gate inside the INFINITIX dashboard, not a replacement for Home Assistant permissions: a Home Assistant
   administrator can still use Home Assistant itself. A forgotten password has no recovery in the UI (reset by editing the INFINITIX storage in Home Assistant).
3. **"Now at home" card.** Lists, per room, what is on right now: lights (count), switches, fans, A/C (mode and target), playing media, unlocked locks,
   vacuum cleaning, open covers; "everything is off" when nothing is; tap a room to open it; updates live; more than 6 rooms collapse.

**Verified**
- pytest: **89 passed** (+5 in `tests/test_technician.py`: hash/salt, full set → lock → locked API → wrong/right login → change → remove flow, lockout after 5 wrong
  passwords even for the right one, members refused, config validation of the stored record, hash never in `get_config`).
- Demo harness in Chromium at 1747×850 (desktop two columns, no empty left area), 390 px (phone) and 1200 px; technician flow with the mock server (wrong password message,
  correct password unlocks settings/lock/HA items, settings shows the password panel); no console errors.

**Not verified:** the technician UI and the "now at home" card on a running Home Assistant (demo mock and the pytest HA harness only); the wizard password field end to end; real tablets.

## 0.9.6 (2026-12-05) – receipt history, language switch, phone / tablet / desktop
1. **Where scanned receipts went.** Before: "saved N items" only stored the *last paid price per product*, visible only next to a product that
   was on the list – nothing to browse. Now: new page "Prices and receipt history" (☰ menu, and a button on the shopping page; after saving a scan
   a note with a "show history" button). Tab *Products*: every saved product grouped by supermarket section, last price, store, date, ▲▼ versus
   the previous price and earlier prices, search. Tab *Receipts*: every scanned receipt (date, store, lines, total, who saved it; admin can delete a
   receipt – saved prices stay). Stored in `purchases` (max 500 receipts) and `prices[*].history` (12 points, one per day); storage v11 (additive).
   Readable by every user, saving/deleting is admin-only as before. No receipt photo is kept (unchanged).
2. **Language** chips in the ☰ menu (he / en / ru), at any time. It is remembered on this device (browser storage) and does not change
   the home's default language (Settings); changing the default in Settings clears the device choice.
3. **Three modes.** Phone (<640 px): slim top bar, navigation (home, rooms, ☰) in a bottom bar with icons above labels. Tablet (640–1100 px)
   and desktop: navigation on top; tablet has larger touch targets, desktop a centred page and denser cards. Automatic by the dashboard width,
   or forced per device from the ☰ menu ("Display"). Rail layout is used only on tablet/desktop.
- Verified: pytest **84 passed** (+2: price history/receipt helpers, scan-save -> list for any user -> admin-only delete -> not_found).
  Live HA 2026.11.1 + Chromium: saved two receipts through `prices/set_many`, history page for admin (2 receipts, delete buttons) and a member
  (same data, no delete), no console errors. Demo harness at 390 / 820 / 1440 px: bottom bar only on phone, top tabs on tablet and desktop,
  language switch he->en flips direction and text and survives reload, forced "desktop" on a phone-sized window works.
- Not verified: a real receipt scan with a real AI Task service, real phones/tablets (only emulated viewports).

## 0.9.5 (2026-12-05) – when alerts reach me: schedule, condition, pause
- Removed the "open shopping list" box from "My phone notifications" (the list stays in the ☰ menu and on the home page).
- For each ticked alert type, per person: **when** – always / only at certain hours and days (overnight windows supported) / only while the
  alarm is armed / only when nobody is home (every `person` entity not_home) – and a **gap** (no limit, 1, 5, 15, 30, 60, 180 min).
  Urgent alerts (alarm going off, smoke/gas, leak) ignore all of this. Rules are stored per user (`user_notify[uid].rules`, storage v10 unchanged:
  additive key), validated on save.
- Verified: pytest **82 passed** (+4: validation, schedule/armed/away logic incl. overnight windows, gap + urgent bypass, ws round-trip).
  Live HA 2026.11.1 with a real `mobile_app` registration: camera motion while the panel is disarmed -> no push; while armed -> push to that
  user's phone; a second motion inside the 5-minute gap -> none; invalid rule rejected (`invalid_format`); in the browser mode/time/gap persist
  across reload; shopping box gone. Not verified: real phones, "away" with real person entities, the schedule against real clock time on a live
  HA (covered by unit tests with fixed times).

## 0.9.4 (2026-12-05) – your logo in the side menu
The side menu header shows the INFINITIX logo (`frontend/brand/infinitix-logo.png`, dark-theme variant `-dark.png`, taken from the repo's own files).
If the image cannot be loaded the word INFINITIX is shown instead. Verified in Chromium (demo page): image loads (440 px wide), drawer renders.

## 0.9.3 (2026-12-05) – INFINITIX's own side menu; alerts by type
- One ☰ button replaces the row of small icons (✎ ⚙ 🔔 🛒) and Home Assistant's own menu button in the top bar. It opens INFINITIX's own
  drawer (from the reading-direction start side: right in Hebrew): home and rooms, shopping list, my phone notifications, and for administrators
  edit mode, manage entities, scenarios, cameras, devices, media, alarm, settings, reopen wizard, handover, exit; the last entry toggles Home
  Assistant's own sidebar. The tablet "⋯" button opens the same drawer. Esc closes it; choosing an entry closes it.
- The notifications page has, for administrators, a "by alert type" section: for each of alarm / camera / smoke / leak / door / shopping,
  tick which people receive it. Same data as the per-person panels.
- Verified live (HA 2026.11.1 + Chromium, 390 px): drawer lists all entries for admin, member sees only home/rooms/shopping/notifications; admin
  entries open cameras, alarm, notifications and settings pages; Esc closes; no console errors; 78 pytest passed (no backend change).
- Not verified: real phones. The pages/systems/layout screens visible in the user's own screenshot are not part of this code line.

## 0.9.2 (2026-12-05) – shortcuts no longer depend on the top bar
Live check found that with the tablet option "hide navigation" the 🔔/🛒 top-bar buttons were hidden, and in the Rail layout the home
page had no copy of them at all (0 buttons). Now two large shortcut buttons (my phone notifications, shopping list) are in the body of the
home page in every layout, in the tablet "⋯" menu, and in Settings. Verified live (member user, Chromium): mosaic+hide-nav, rail+hide-nav,
rail, stage, rows at 390 px – shortcut present and the page opens, no console errors. Not verified: real phones.

## 0.9.1 – per-user phone notifications and shopping shortcut (2026-12-05)
Why: shopping management was reachable only through a dashboard "shopping" card, and phone notifications were a single
admin-chosen list, not per person. Now every signed-in user has 🔔 (my notifications) and, when a shopping list exists, 🛒 in the
top bar of the dashboard. Phones are found from HA's own `mobile_app` entries (owner = the user who signed in to the app).
Each person picks which categories (alarm, camera, smoke/gas, leak, door, shopping changes by others) reach their own phones;
an admin can set it for the others. Nothing is sent to a phone whose owner has not opted in. The admin-wide lists in Settings still work.

**Verified**
- pytest 2026.10.4: **78 passed** (+6 in tests/test_user_notify.py: validation/migration, own vs others, member cannot edit/test/see
  others and `get_config` hides `user_notify`, security alert only to opted-in phones, shopping change skips the person who made it,
  test message reaches only that person's phones).
- Live HA 2026.11.1 + Chromium with real `mobile_app` registrations for admin and a second user: each user sees only their own phone;
  member has 🔔 and 🛒 and no ⚙; setting saved; member opens the shopping page (19 controls); admin sees own + other user; errors: none.
  Bug found live and fixed: the same phone listed twice after re-registration.

**Not verified**: delivery to real phones ("ok" means HA accepted the notify call; the live test push URL was a dummy), camera
snapshot on phones, shopping list with the real Shopping list integration beyond the page opening.

## 0.9.0 (2026-12-04) – alarm systems and music joined to the 0.8 line
The GitHub repository held two lines of the project. The 0.4 line had `alarms.py`, `music.py` and their panel files (`alarm.js`,
`music.js`) but nothing connected them (no websocket commands, no wizard step), and the 0.8 uploads overwrote the files that did
connect them. This version joins them to 0.8.2:
- **Alarm system** (Risco, PIMA, Paradox): wizard step 8 of 10 and Settings. Risco = HA's own `risco` integration flow; PIMA = the
  community integration when installed; Paradox = the PAI add-on over MQTT (entities detected by manufacturer). Codes go straight to
  HA's flow and are cleared from the page. Admin only.
- **Music** (Spotify personal accounts, Music Assistant / YouTube Music): panel in the Media step and Media page; each household
  member picks "my music" player, shown on the home screen. Stored as `music_accounts` (schema 9); members never receive the table
  or the phone-service list in `get_config`.
- Tests ported from the 0.4 line (`test_alarms.py`, `test_music.py`); both need `pyrisco`, `music-assistant-client`, `mutagen`, `ha-ffmpeg`
  in the test environment because HA's flows import them.

**Verified:** pytest on 2026.10.4: **72 passed**. Live HA 2026.11.1 + Chromium: Settings -> alarm page lists Risco / PIMA / Paradox /
none; "connect Risco" starts HA's real Risco flow (menu shown); Paradox reports that MQTT is missing; the media page shows the music
panel; the wizard has 10 steps with "Alarm system" as step 8; no page errors.
**Not verified:** any real alarm panel, real Spotify / Music Assistant accounts, my-music on a real home screen with players.
**Not joined (files exist in the repository but nothing was connected, and I have not seen the version that used them):**
`systems.js`, `pages.js`, `layout.js`, `saver.js` (system navigation, personal pages, per-device layout, screensaver),
`features.py` (a free/pro proposal), `i18n_v4.js` (only the alarm and music strings were taken), and the older brand presets in
`camera_brands.py` (replaced by the six-brand version of 0.8.0).
Wizard progress saved before this version at step 8 or later moves one step (a step was inserted).

## 0.8.2 (2026-12-04) – separate Gregorian and Hebrew dates
The scenarios page now shows two separate lines: "Gregorian date: 04/12/2026" (dd/mm/yyyy, same in all languages) and "Hebrew date:
24 Kislev 5787". Verified: the two functions return `04/12/2026` and `24 בכסלו 5787` for 4 Dec 2026; he/en/ru keys identical; pytest 66 passed.
Not checked in a browser. The date text inside schedule summaries ("next run") still shows both together.

## 0.8.1 (2026-12-04) – devices found on the Zigbee/Matter network, name and room
The "Add devices" page (wizard step 3 and Settings) now lists each device Home Assistant has for Matter / ZHA / Zigbee2MQTT, with
manufacturer, model and what it exposes (switch, sensor, light...). Devices that appear while the network is open are shown under
"devices added just now". Every row has a name field, a room picker (only rooms that are real HA areas) and Save, which sets the
device's name and area in HA's device registry (the same two fields HA's own device page edits). Only Matter / ZHA / MQTT devices
can be changed, the area must exist, "no room" clears it; admin only. What the admin is typing survives the 4-second refresh.

**Verified:** pytest on 2026.10.4: **66 passed** (+1: rename + room, status shows the new name/area, a non-paired device is refused,
unknown area refused, clearing the room); the page markup rendered with sample devices (rows, save buttons, room options, selected room,
entity kinds, rooms without an area hidden); he/en/ru keys identical.
**Not verified:** a real Zigbee2MQTT network (devices appear only after Zigbee2MQTT publishes them to HA through MQTT discovery;
the "added just now" list was not exercised against a live joining device), the page in a browser with real devices.

## 0.8.0 additions (2026-12-04) – push notifications per system + brand-first camera adding
Added: (1) phone push notifications per system, configured in Settings and in wizard step 5 (scenarios): alarm panel armed /
disarmed / triggered, camera motion (with a picture of the camera that is on the same HA device), smoke / gas / CO, water leak,
door/window (off by default), per-sensor cooldown (an alarm going off is never rate-limited), admin-only "send test message".
Sent only through the `notify.*` services the admin ticks. (2) Camera adding starts from a brand picker: Hikvision, Uniview,
Provision-ISR, Reolink, Nx Witness, Dahua. Storage schema 8 (`push`).

**How "connect through the brand's own SDK" is done (honest scope):** no vendor SDK is bundled and INFINITIX speaks no camera
protocol. Per brand it drives the best path Home Assistant itself offers:
- Reolink, Hikvision: HA's own integration (config flow, checked in HA 2026.11.1: `reolink`, `hikvision`), ONVIF as the alternative.
- Uniview, Provision-ISR, Dahua: HA's ONVIF integration; Uniview and Dahua also offer a manufacturer RTSP address via HA's Generic camera.
- Nx Witness: Generic camera with `rtsp://server:7001/<cameraId>?stream=0` and a digest user (as documented by Nx and in the HA community).
- Provision-ISR has no RTSP option because no vendor-documented path was verified.
- Brand is also suggested from the ONVIF discovery text (name / hardware): a hint, not a promise.
- Logos: manufacturer logos are trademarks and are not shipped; the tile shows the brand name, and a file `frontend/brands/<id>.svg|png` shows your own logo.
RTSP patterns used (vendor docs): Dahua `/cam/realmonitor?channel=N&subtype=0`; Uniview NVR `/unicast/cN/s0/live`.

**Verified**
- pytest on 2026.10.4: **65 passed** (+10: classification of alarm/motion/smoke/leak/door, messages he/en/ru, validation and migration,
  real send with camera snapshot payload, cooldown, disabled category silent, no services = no push, admin-only commands, brand
  detection, RTSP URL building with percent-encoded credentials, catalogue, validation errors).
- Live HA 2026.11.1 with a test-only stand-in `notify` service and HA's real manual alarm panel: migration adds `push`; invalid
  service names are rejected; test message delivered; arming, triggering (priority payload) and disarming each produced one push;
  a template motion sensor produced one push; the push log shows results per service. Camera brand adding reached HA's real flows:
  Reolink and Hikvision return HA's own `cannot_connect`, Dahua ONVIF returns HA's ONVIF error, Uniview RTSP and Nx via the Generic
  flow return HA's `timeout` / `unable_still_load` (closed address); an empty Nx camera ID is refused; the password did not appear in the HA log.
- Chromium: push panel in Settings (phone list, categories, cooldown, test result, persists after reload); brand picker with six
  tiles + "other brand", per-brand method selector and fields (Uniview ONVIF/RTSP, Nx camera ID, Provision hint, Reolink native); the
  password field is cleared after a failed attempt; a non-admin user has no settings.

**Not verified (no hardware here)**
- Any real camera (all six brands): successful adding, entity creation, RTSP paths on real models, Hikvision/Reolink native flows to completion.
- Real phone push: that the companion app shows the picture from `/api/camera_proxy/<camera>` (Android `image`, iOS `attachment.url`,
  as documented by the app) and the priority behaviour. Only the payload sent to the notify service was checked.
- Whether a motion sensor and its camera share a device in a given setup (otherwise the push has no picture).
- Adding through Hikvision/Reolink takes up to ~90 s to fail on an address that does not answer (HA's own timeout); the panel shows a wait note.

## 0.7.0 additions (2026-12-04) – last paid price + receipt scan
Added: last paid price per product (stored by INFINITIX under the product name, case/space-insensitive; shown next to each
shopping item with date and store; any signed-in user can set or clear a price by hand), and "scan a receipt" for admins: photo
-> HA media-source upload -> `ai_task.generate_data` (structured items + store) -> review screen (editable names/prices, datalist of
current list items for matching) -> save. The uploaded photo is deleted right after reading. Storage schema v7 (`prices`);
websocket `prices/list|set|set_many`, `receipt/status|scan`; a general config save never overwrites prices.

**Verified on real Home Assistant 2026.11.1 (test instance)**
- Manual price: entered on an item, shown with date; Dana (non-admin) sees prices but has no scan control.
- Receipt chain through HA's REAL services: panel upload via `/api/media_source/local_source/upload`, then `ai_task.generate_data`
  validated with HA's own structure schema; a stand-in AI provider (test-only entity, not shipped) received the real uploaded
  file (1615 bytes, image/jpeg) and the structure; review rows appeared; saving stored prices (matched list items showed them);
  the media folder was empty afterwards (photo deleted). This also exposed two real requirements fixed before release:
  `entity_id` is required unless a preferred AI entity is set, and `media_content_type` is required.
- Unit tests: 55 passed (on 2026.10.4).

**Not verified**
- Reading a REAL receipt. No AI provider (Google/OpenAI/Anthropic) was available; the stand-in returned canned lines. Accuracy
  for Hebrew receipts, discounts, weighed items and multi-line product names is unknown and will need review by the user.
- The photo goes to whichever AI provider the admin configured in HA; HEIC support depends on that provider.
- Matching is by product name only: "חלב 3%" on the receipt does not match "חלב" in the list unless the name is edited in the review.
- Scanning is admin-only (HA's upload API is admin-only). Currency symbol comes from HA's currency setting.

## 0.6.0 additions (2026-12-04) – shopping-list change notifications
Added: a server-side watcher on the shopping to-do list(s) (`todo.shopping_list`, or any todo entity whose card is "shopping").
When the open-item count changes it works out who did it (state-change context `user_id`), names the added/removed items by
diffing `todo.get_items` before/after, pushes an event to every open panel (toast for everyone except the person who made the
change) and optionally calls admin-selected `notify.*` services (phones). Storage schema v6 (`shopping.push_services`);
websocket `shopping/subscribe` (any user) and `shopping/notify_services` (admin); settings block to choose notify services.

**Verified on real Home Assistant 2026.11.1 (test instance, two real users: Admin and Dana)**
- Dana adds an item (service call with her token) -> Admin's open panel shows "Dana updated the shopping list – added: ..."
  and Dana's own panel shows nothing; the reverse (Admin adds -> only Dana sees it) and a tick/complete ("removed/ticked") also work.
- Settings block renders (no notify services exist on the test instance, so the empty-state text appeared).
- Unit tests: 50 passed (on 2026.10.4), including event content, unknown notify service skipped, edit without count change ignored,
  automation (no user) reported as "Someone", other todo lists ignored, validation and v5 -> v6 migration.

**Not verified**
- A real phone push (no Home Assistant mobile app / `notify.mobile_app_*` here; the call path is covered by a unit test with a fake service).
- Voice-assistant changes (no user context -> shown as "Someone", by design).
- Limits: only people with the panel open get the toast (no push to a closed panel); phone push goes to every selected service,
  including the phone of the person who made the change (no user-to-phone mapping in HA); editing item text is not reported.

## 0.5.0 additions (2026-12-04) – alert-only scenarios, extra condition, safety ideas, palette
Source of ideas: the attached Smart Control 360 v1.33.0 file (behavior "run or notify", an extra condition on a scenario,
safety scenarios for smoke/gas and water leaks). Its changelog is not in the file, so no "what changed in v1.33.0" claim is made.
Added: storage schema v5 (`behavior` run/notify, `message`, `condition`, server-owned `alert`); a scenario can only raise an
alert (dashboard banner for every user + HA persistent notification, until acknowledged); an optional extra condition checked
when the trigger fires (a missing/unavailable sensor means the scenario does not run); ideas "smoke or gas alert" and "water
leak alert" pick the first matching binary_sensor by device class; websocket `alerts/list` and `alerts/dismiss` (any signed-in
user); light-theme tokens moved toward the reference (ground #f4f7f8, border #dce6eb, muted #4b616c, link ink #0e7c99).

**Verified on real Home Assistant 2026.11.1 (test instance)**
- v4 → v5 migration of existing scenarios; save with condition + notify; condition false → `skipped_condition`, no alert;
  condition removed → alert raised on the state change, listed by `alerts/list`, and present in HA's own notifications
  (`persistent_notification/get`); dismissing from the panel removed the banner.
- Panel in Chromium (desktop): alert banner on home + dismiss, 14 ideas in the gallery, alert-only builder step, extra
  condition editor, summary text, saved list. No page errors other than HA's own.
- Unit tests: 46 passed (on 2026.10.4).

**Not verified**
- Real smoke/leak detectors (device-class matching tested by code path only; the test home has none, so the sensor was picked by hand).
- Alerts refresh by polling every 20 s while the panel is open; there is no push, no sound, no phone notification.
- Dismissing a persistent notification from HA's own bell does not clear the INFINITIX banner (and vice versa is cleared).
- Dark-theme palette not re-reviewed; Russian wording; touch behaviour.
- Still not ported from Smart Control: hardware catalog, Lanbon panels, simulator, installer roles, subscriptions,
  shopping-trip planning with lead reminders.

## 0.4.0 additions (2026-11-22) – easy scenario builder, dashboard buttons, handover protocol
Added: scenario schema v4 (per-device action `op` + optional value: lights on/off with brightness, covers open/close/stop,
climate off/cool/heat/auto/set temperature, media on/off, lock **lock only**, vacuum, scene/script), new triggers (manual button,
state change: equals/above/below), per-scenario "show on dashboard" + icon, a 3-step builder with 11 ready-made ideas that tick
matching devices by domain/room name, one-tap buttons on the home screen (any signed-in user can press; only admin edits), and a
printable handover protocol (rooms, devices, scenarios, signature lines; no credentials).

**Verified on real Home Assistant 2026.11.1 (test instance, not a real home)**
- v3 → v4 storage migration of an existing scenario (old `state` action became `op`).
- websocket: save with op/value/state trigger/dashboard/icon; `quick_list` returns only dashboard scenarios; `quick_run` on a
  non-dashboard scenario is refused (`not_found`); unlock op, light value 500 and climate temperature without a value are rejected.
- A state-trigger scenario fired when `input_boolean.night_mode` turned on (recorded as ran/ok).
- Panel in Chromium (Playwright), desktop 1100px and mobile 390px: gallery of 12 tiles, 3-step builder, validation messages,
  summary text, save, list, state-trigger path, home-screen buttons + press + failure badge, handover download, the builder
  inside wizard step 5. No page errors except HA's own frontend ones (`Object`, `addEventListener` of undefined).
- Unit tests: 42 passed (on 2026.10.4; the pytest harness is not available for 2026.11.1).

**Not verified**
- Real devices: the test lights/covers are templates. A press on the test "Leave" button showed a failure badge because the
  template light writes brightness into an `input_number` limited to 0–100 (test-fixture quirk, the panel reported it correctly).
- Ready-made ideas guess rooms by name (living room / entrance in he/en/ru); other room names are not matched, the user ticks manually.
- Scenarios firing at a real sunset/candle lighting, catch-up after restart, touch behaviour, Russian wording quality.
- From the Smart Control 360 file only the ideas (scenario templates, trigger kinds, handover protocol, palette tones) were taken.
  Not ported: hardware catalog, Lanbon panels, simulator, installer roles, subscriptions/licensing.

## 0.2.0 additions (2026-11-14) – what was and was not tested
Added: palette from infinitix.co.il (values extracted earlier; the site was not re-fetched), language choice (he/en/ru) as
the first wizard step, ONVIF camera adding, four layouts (Mosaic/Rows/Rail/Stage), storage schema v3 (v1→v2 layout rename,
v3 scenarios; pre-migration backup kept), server-side scenarios (Shabbat timer, sunrise/sunset, Jewish-calendar times),
shopping-list card on HA `todo` entities.

**Verified on real Home Assistant**
- pytest on 2026.10.4: **33 passed** (22 earlier + 11 new: scenario validation, Shabbat condition never guesses when the sensor
  is unavailable, migration v1→v3, `ru` language, camera input checks, time/Jewish-calendar triggers firing through HA's
  scheduler, admin-only scenario commands, general config save not wiping scenarios).
  pytest cannot be imported on 2026.11.1 (no harness release yet), so unit tests run on 2026.10.4.
- Live HA **2026.11.1** (real process, Chromium): wizard with 3 languages (RTL/LTR switch), Rubik font loaded, 9-step flow,
  four layouts rendered, v1→v2 migration ran with backup, camera WS endpoints (discover, add to a closed port returns HA's own
  `onvif_error`, bad host/port rejected, non-admin gets `unauthorized`).
- Live 2026.11.1 with HA's real **Jewish Calendar** integration added: entity keys and unique-id pattern match what the
  runner resolves (`upcoming_candle_lighting`, `upcoming_havdalah`, `issur_melacha_in_effect`); scenarios saved over WS,
  next-run computed from the real havdalah sensor (18:20 UTC on the test day), conditional scenario ran with `force`, last
  run persisted, bad payloads (lock domain, offset 9999) rejected. UI: template → editor → save → list → run now.
- Live shopping list (`todo.shopping_list`, classified as the `shopping` card with high confidence): multi-item add (comma /
  new line / semicolon, duplicates dropped), grouping by section, tick, remove, clear completed – all through HA todo services.
- Fixed this round: `device_registry.devices` deprecation warning (iterating the registry).

**Not verified (do not rely on these yet)**
- **A real ONVIF camera**: adding, entity creation, discovery on a real LAN. Only error paths were exercised.
- **A scenario firing on its real schedule on a real device**: firing was tested with HA's time-travel test helper and a
  forced run on the live instance, not by waiting for a real sunset/candle-lighting. Whether the Jewish Calendar sensors
  roll over to the next event exactly when expected was not observed (on the test day `upcoming_candle_lighting` was a
  past time; the runner then waits for the sensor to change).
- Catch-up after an HA restart (a scenario due while HA was down is skipped, not replayed).
- Sunrise/sunset triggers: `next_run` computed live; firing at the real sun event not observed.
- Stage swipe on a touch device; Rail/Stage on narrow phones; layout choice inside the wizard preview (shows Mosaic content).
- Russian text is a machine-assisted draft and needs native review.
- Not built: Pro/licence gating of layouts, purchase-history suggestions for the shopping list, scenarios beyond
  light/switch/fan/input_boolean on/off (+ light brightness).
- Camera passwords are passed to HA's own ONVIF flow and are not stored by INFINITIX (code review + UI state cleared), not
  audited beyond that.

# 0.1.0 baseline

## A. Verified against real Home Assistant
**A1. pytest with the HA test harness (pytest-homeassistant-custom-component 0.13.316) – 22 passed.**
Config flow (single entry), options flow, panel registered/removed, scan is read-only, admin commands rejected
for a non-admin token, inventory filtered by user permission, save persists across reload and re-discovery keeps
user choices, invalid config rejected, classification, import/export with re-mapping, migration defaults.

**A2. Live HA 2026.2.3 instance (real `hass` process, real HTTP/WebSocket, Chromium via Playwright).**
Entities: HA `template` sensor/light/cover/switch + HA's built-in `demo` integration (lights, covers, climate,
locks, alarm, media players, cameras, weather); 3 areas created via the registry API.
- INFINITIX added through the real REST config flow; `/infinitix_static/infinitix-panel.js` served (200).
- Panel loads inside the real HA frontend; wizard appears; real areas (סלון, חדר שינה, מטבח) and an
  "unassigned" group (72 entities) were discovered; wizard finished; dashboard rendered with real temperatures/weather.
- Saved config in `.storage/infinitix.config` (`wizard.completed: true`); after a full HA restart the wizard did not
  re-appear and the dashboard loaded.
- Real control: clicking the cards sent `light.turn_off` (×2) and `cover.open_cover` via `hass.callService`; HA states
  changed `on→off`, `on→off`, `open→opening`.
- Scripts: `tools/live_e2e/` (configuration.yaml, tok.py, areas.py, e2e.js, ctl.js).

**A3. HA 2026.11.1 (the user's version; real `hass` process + Chromium).**
- pytest could NOT be run on 2026.11.1: `pytest-homeassistant-custom-component` has no release for it yet (0.13.375 targets 2026.10.4 and fails to import on 2026.11.1). Instead the same 22 unit tests passed on **2026.10.4**.
- Live on 2026.11.1: config flow adds INFINITIX, static files served, panel loads in the new frontend, wizard (RTL) completes, rooms (סלון/חדר שינה/מטבח) discovered from areas, dashboard renders, and a card tap sent `light.turn_on/turn_off`; HA state changed each time.
- **Bug found and fixed on this run (affects all versions):** after tapping a card's button the card stayed stale because live refresh was skipped while the tapped button kept focus. Fixed in `js/app.js` (skip only for input/select/textarea; keyboard focus restored). Re-verified: card text follows HA state (פעיל ↔ כבוי) after each tap. The earlier 2026.2.3 run only checked HA's state, not the card refresh.
- 2026.11 changes noted: entity naming change (cards show `friendly_name` when present, still available in 2026.11.1; HA plans to deprecate it – not yet adapted); HA now shows a "Confirm new HTTP server configuration" dialog when the port changes (test config only).
- Not re-run on 2026.11.1: restart persistence, demo-integration entities (cameras, locks, alarm, media), Marketplace installation.

## B. Demo only (not connected to HA)
`frontend/demo/index.html` (banner "DEMO MODE"): RTL layout at 390×844, 1024×768, 1440×900 – no console errors.

## C. Not tested / known limitations
- Brand assets: (0.1.0 note, partly superseded in 0.2.0: the palette was later extracted; the logo is still a text wordmark "INFINITIX" + ∞, no official logo/imagery/favicon.)
- Not tested: real devices/hardware, HA versions other than those above, Safari/iOS/Android, wall-tablet kiosk hardware, light/dark/auto
  visually on live HA, landscape/portrait on real devices, camera streaming (demo cameras only exist; stream playback
  was not exercised), alarm/lock confirmation flow and media player controls on live HA, edit mode drag/reorder,
  export/import UI on live HA (covered by unit tests of the pure logic only), a few hundred entities performance.
- Offline: no external URLs in the frontend code (grep); not tested with the network physically cut.
- Narrow phones (<~400px) hide the "INFINITIX" word in the top bar and show only ∞.
- No bundler: the frontend is plain ES modules (works without Node; no minification).
- `manifest.json` documentation/issue URLs are placeholders (`github.com/infinitix/infinitix-smart-home`) – replace.
- Marketplace/HACS: `hacs.json` provided and layout follows HACS conventions; installing through the 2026.11 Marketplace (or HACS) itself was not tested.
- Inline `ha-icon` shows as a plain glyph on the demo page only.
