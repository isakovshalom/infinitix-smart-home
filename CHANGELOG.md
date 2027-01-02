# Changelog

All notable changes are listed here. Versions follow semantic versioning (MAJOR.MINOR.PATCH); the single
source of truth is the `VERSION` file. Detailed verification notes per version are in `docs/TEST_REPORT.md`.

## 0.81.1

- Removed eleven unrelated Python packages that 0.81.0 carried by mistake. They were never loaded or run; the download is small again. Nothing else changed.

## 0.81.0

- A new screen for one camera, for live and for recordings alike. The picture and the timeline stay in place and only the log of events scrolls. Pause, ten seconds back and on, sound and full screen lie on the picture; a touch shows or hides them, and they go away by themselves while it plays.
- One row of signs for the previous and the next event, the day, the speed and saving, in place of large buttons. An event plays at once in the picture above, and the log can show only people, or only cars and pets.
- "Live" and "Back to live" are always in the same place. The live picture can be held, and while a finger moves the time a small preview follows.
- On a phone the camera takes the whole screen, with its own way back; on a computer the log lies beside the picture. "Recordings" and the messages on a phone open the same screen. Several cameras together are as they were.
- Fixed: a touch close to now, or after the last recording, showed a black picture. Now the last recording before it plays.
- Recordings start without sound, like live; the loudspeaker on the picture switches it on.

## 0.80.0

- Recordings on another disk of the computer: the camera settings list the disks, and one press moves the recordings there. Frigate is stopped, the old folder laid aside, the disk connected, the files copied (also the learned faces and the locked recordings), Frigate started again, and it is checked that it really records there. Nothing is formatted or deleted on the disk.
- If a step fails before Frigate runs again, also by a power cut, everything is put back by itself.
- A way back to the main disk, and the old copy on the main disk is deleted only when asked for.
- An alert when the disk of the recordings is disconnected.
- Needs a system version from October 2026 or newer (local disks), and Frigate as an app on the same computer.

## 0.79.0

- Areas in the picture: the technician marks a part of a camera's picture, such as the path to the door, by dragging corners over the real picture, and tries it with a test person. Frigate keeps the areas and decides who came in, by the feet. They hold at once, without a restart, and the settings of the server are backed up before every change.
- Alerts for each camera by itself, for every user: like the general choice, a choice of its own, or none; and from the whole picture or only from chosen areas. The message names the area.
- Camera scenarios can wait for an area as well. An area that a scenario or Frigate itself uses cannot be deleted by mistake.
- Recording, the timeline and the log do not change. When an area is deleted, whoever chose it is told about the whole picture again.

## 0.78.2

- Fixed: after an update a phone or a browser could go on showing the previous version's screens, because it kept the older files. Every version now has its own address, so all files are new right after the update.

## 0.78.1

- Cameras over the whole screen: the pictures now really fill it, from edge to edge, and the timeline lies on them at the bottom. A picture can lose a little at its edges for that; one button shows it whole.
- A clear "Back" button. With one camera or a recording a tap on the picture hides the timeline and brings it back.
- Fixed: after turning the phone without touching it first, the bars of the phone and of the browser stayed. The full screen is now asked for in the moment of the turn, where a browser allows it, and otherwise with the first touch.

## 0.78.0

- Cameras over the whole screen, with the timeline below: by the arrow on the pictures, or by turning a phone on its side. One, four, eight or sixteen pictures, one camera, and the recordings. All pictures together are made as large as they can be.
- On the large pictures: the timeline can be hidden for even larger ones, a camera is opened by a tap, and the arrow or turning the phone back closes it. Where a browser has no full screen for pages (iPhone), the page itself fills the window.
- The older buttons "Full screen" open the same view, so the timeline is there too.
- Fixed: after choosing how many pictures are shown, the choice could jump back for a moment or for good when a camera saw something just then.

## 0.77.1

- Fixed: zooming the timeline of the cameras with two fingers only worked when both fingers were on the thin line. Now one of them is enough, and the hours below count as the line. The line is taller on touch screens.
- Fixed: on a phone the seconds were written over each other. What does not fit is not written any more.
- Fixed: under the live pictures the zoom buttons were far below the line, outside a phone's screen. They are above it now, and the line no longer moves when it is touched for the first time.
- New: plus and minus with the width in words, down to 30 seconds; two quick taps come closer; the mouse wheel is faster; seconds from ten minutes down.
- New: the timeline also under a single live camera.

## 0.77.0

- Scenarios can start from a camera: a known person (chosen people and how sure it has to be), an unknown person, any person, a car, a pet. Never movement alone. Chosen cameras, always / when dark / between hours, a pause between runs. It is the same engine, so days, Shabbat and the extra condition count as well.
- "Switch off again after": only what the scenario itself switched on goes off, and only once the person or the car has left the picture.
- "What would have happened in the last day?" in the builder: checked against the recordings, nothing is switched.
- Three ready-made ideas: an unknown person at night, somebody known arrives, a car arrives.
- Safety: a camera scenario cannot run a scene or a script, and, like every scenario, opens no lock and nothing that is recognised as a gate or a door. Only the technician connects scenarios to cameras. When such a scenario ran is shown only to people who may see the recordings.
- Without the recognition of faces a scenario for an unknown person does not run, because then everybody would be unknown.
- Going back to an older version: a camera scenario shows there as one with a button, and does not run by itself.

## 0.76.0

- Cameras: a new part "Faces", only for administrators and extended members ("trusted" level, together with cameras and recordings). The server checks it, and every change is written in the system log.
- People: add somebody from pictures or from faces the cameras saw, move and delete pictures, rename, delete a person with every picture. Adding somebody new needs a confirmation that this person agreed.
- Faces to sort: what the cameras saw lately. Several pictures of one person are given a name at once. A rough look at each picture warns about blur, night pictures and faces that are too small. Somebody who may not see a camera does not see its faces either.
- "This is not ...": corrects the name of an event. The server learns who somebody is, never who somebody is not, so nothing is learned from a correction by itself.
- Test a picture: whom does the system recognise? The picture is not kept.
- Camera alerts can be limited to chosen people. Everybody chooses for themselves, here or in "My notifications".
- Opening a gate by face is not part of this version.

## 0.75.0

- Camera settings: a page part for the disk of the recordings. What recordings, other things and free space take, what each camera uses and what a day of its continuous recording takes (as Frigate measures it), and for how many days the disk lasts.
- While the recording settings are moved, it says how much space they need and whether there is room. Movement and objects are counted from the recordings of the last day; where that was never measured, it says that it is a rough guess.
- A calculator for choosing a disk before buying: size, number of cameras and their rate.
- Two new kinds of camera alerts: a camera stopped recording (although it has a picture), and, for administrators, the disk of the recordings is almost full. With recycling on, a low disk is told only when nothing is left to recycle.
- Network drive (NAS): the steps and a button to the storage page of the system, where the drive and its password are kept. INFINITIX shows whether recordings really go to a network drive, and tells when they stop going there, because Frigate then quietly goes on with the local disk.
- Fixed: "camera disconnected" might never have been sent. Frigate calls an unreachable camera "online" for a moment whenever it tries again, and that began the count anew.
- People who already chose kinds of alerts switch the two new ones on by themselves, in "My notifications".

## 0.74.0

- Cameras: a recording can be **locked**, either the event that is shown or a clip of up to 30 minutes from the shown moment. Frigate then makes a file of it, a copy without loss, that neither the set days nor recycling delete. The screen says when it is really locked, and when it failed.
- New tab "Saved": all locked recordings with a picture, who locked them, watching, downloading (with that permission) and, for the technician only, deleting for good. What was exported in Frigate itself is listed too.
- Why a file: marking an event as "retained" in Frigate 0.18 keeps its entry and picture, but not its video once its days are over.
- New permission "Locking recordings against deletion", off for regular users. Locking and deleting are written in the system log.
- Events that a person has not watched yet have a blue dot, and the Events tab shows how many there are. "Only not watched" filters them, "Mark all as watched" clears them. This is kept per person; somebody new starts with the last day.
- Connecting a camera server: when it answers without encryption, the message says so and what to do, instead of "does not answer".

## 0.73.0

- Camera timelines (recordings, and under the live pictures): from a whole day down to seconds. Come closer with two fingers, the mouse wheel, the buttons (day, 6 hours, hour, 10 minutes, minute) or + and - on the keyboard.
- Closer than a day, the mark stands still and the time is dragged under it, so a moment can be chosen to the second. Written times and small marks follow the zoom. A tap still goes to a place.
- While dragging, the picture follows where the recording is already open.
- Recordings under the live wall start sooner: previews no longer load to their end and hold up the connection.
- Systems: every system page (lighting, shading, climate, energy, security, media, sensors and your own systems) has an "Edit" button. Order by arrows or dragging, size, name, hide and show, and with or without the headings of the spaces. The page of systems itself can be ordered too, and systems hidden.
- On the security page also: which cameras, whether the cameras stand at the top or the bottom, and whether "seen recently" is shown.
- These arrangements are personal, follow the person to every device, and change nothing for others or on other pages. "Reset" brings the original back.

## 0.72.0

- Cameras in Systems > Security: small pictures with their coloured lights, buttons to live, recordings and events, and what was seen recently. What was on that page stays.
- Cameras on the home screen: in "edit home screen" every person can add a camera card, one large camera or up to four, in three widths and three places. It shows pictures that are renewed every few seconds, not video; a tap opens live. Each person has a card of their own.
- Camera alerts in "My notifications", off until switched on: unknown person, known person with the name, vehicle, pet, and a camera that is disconnected. Motion alone sends nothing, and neither does a parked car. Each person chooses kinds, cameras, hours and the pause between alerts of one camera.
- An alert comes with a picture, and a tap opens the recording of that moment. When the recording is not written yet, the picture is shown and the recording starts by itself.
- A person gets about eight seconds to be recognised before "unknown person" is sent; a name that comes later replaces that alert.
- Camera alerts are in the bell of the app too, with a button to the recording.
- Alerts reach only people who may see the recordings of that camera. The phone gets the picture straight from the home, with an address that holds for 15 minutes.
- The older alert type "Cameras" is now called "Motion sensors", because that is what it is.

## 0.71.0

- INFINITIX CAMERA: a timeline under the live pictures, one for all cameras on the screen. Dragging it shows a light preview of that moment in every picture; letting go plays the recordings in the same places, all at the same time. "Back to live" returns to live.
- While the wall shows a recording, its pictures have an orange line and the word "Recording", and the clock of the recording stands beside the timeline. The live lights are off, so nothing old looks live.
- Up to four cameras play in full on a computer and one on a phone; the others go on with light previews. A tap on a camera opens it in the recordings screen at that moment.
- A camera that recorded nothing then says so and shows no old picture. Times in which no camera recorded are striped and skipped.
- Previous and next event of the cameras on the screen, 10 seconds back and on, pause, the day before and after, and three zoom levels. Keyboard: arrows on the timeline, Escape for live.
- Only for people who may see events and recordings; every preview is checked on the home server for the person and the camera.

## 0.70.0

- Recording settings: **recycling**. When free space on the disk of the recordings falls below a threshold (10 GB unless changed), the oldest recordings of all cameras are deleted until there is room again. Off until the technician switches it on, because deleting is final. The page shows the free space now, up to when recordings were recycled, and says so when deleting recordings cannot help.
- Recordings of the last three hours and events that Frigate marks as kept are never recycled. The threshold can be at most half of the disk. Every round is written in the system log.
- Security: a scenario can no longer open a gate, a garage or a door, whatever it is made of (a cover, a switch, a group or a Home Assistant scene or script with such a name or content). This is refused when a scenario is saved and again when it runs, also for scenarios saved by earlier versions; their other actions still run. Closing and stopping work, and so does the gate's own button.
- The scenarios page lists the scenarios that are affected. A cover that does not say what it is is refused too, until the technician confirms that it is not a gate or a door; this can be taken back.
- The ready-made "Good morning" idea ticks only shutters, not gates.
- Not covered: what a Home Assistant script or automation does inside, when neither its name nor its members show a gate.
- Not in this version: the timeline under the live wall.

## 0.69.0

- INFINITIX CAMERA has a recordings screen: a player, a timeline of the day (the whole day, 6 hours or 1 hour), a calendar that marks the days with a recording, and a log of the day.
- The timeline shows people in blue, objects in green, movement in red (the higher the bar, the more movement) and the times without a recording. Touch or drag it to go to a moment. Playing goes on by itself through the day and skips times without a recording.
- 10 seconds back and on, previous and next event, and five speeds. A tap on an event in the log, in the events screen or under a camera goes to that moment.
- Recording settings for the technician, for all cameras or for one: continuous, on motion and on objects, each with a number of days, and the seconds to keep before and after an event. A copy of Frigate's settings is kept before each change, as before.
- Permissions have a group of their own for cameras: live cameras, events and recordings, and the new "Downloading camera clips" (off for regular users). A download of up to 30 minutes is written in the system log with the name of the person.
- The form "Recording by time" is gone: the timeline does this now.
- Not in this version: the timeline under the live wall, locking a recording against deletion, disk space and a calculator, and recording alerts.

## 0.68.1

- INFINITIX CAMERA: the password of the camera server, and the kept copies of Frigate's settings (they contain the passwords of the cameras), are encrypted on the home server's disk (AES-256-GCM). What 0.68.0 stored in readable form is encrypted at the first start.
- The key is made on the server and lies in a folder that is left out of backups, so a backup holds no readable camera password. After a restore on another machine the password has to be typed again; the page says so.
- Backups made with 0.68.0 still contain the readable password. Change the Frigate password if such a backup left the house.
- Going back to 0.68.0 needs the password to be typed again.

## 0.68.0

- New module, off until a technician connects a server: INFINITIX CAMERA, with a Frigate server (0.18.4 or newer) on a computer in the home network. Menu > "Cameras and security"; settings in Technician settings.
- Live wall of 1, 4, 8 or 16 cameras. Drag a camera onto another and they change places (on a touch screen: hold, then drag; on a keyboard: Ctrl and an arrow). Every user has an order of their own.
- A thin light around a camera shows what it sees: blue a person, red motion, green an object. With the name, when the face is known. A parked car gives no light.
- Events with filters. A tap on an event plays its recording, from five seconds before. Recordings can also be opened by date and time.
- Technician settings: face recognition (least match, unknown limit, number of matches, face size, model) and objects with their certainty, for all cameras or for one. Frigate checks every change; a copy of its settings is kept before each one and can be put back.
- Two new permissions, off for regular users: live cameras, and events and recordings. Each camera can also be limited to chosen people.
- The browser never talks to Frigate. Its address, user and password stay on the home server, and every picture and video is checked there for the person who asks. The server's certificate is remembered, and a changed one is refused until the technician accepts it.
- Not in this version: adding people's faces from INFINITIX, scenarios from cameras, opening the gate, detection zones, storage and health pages.

## 0.67.1

- Adding a car: a connection that was downloaded, or installed without signing in to the car account, was shown as "not installed". Now the page says what is missing (restart, sign-in, switched off, new sign-in, not working, no car in it) with a button to the right screen.
- "Check again" shows that it is checking and what it found. Before, it gave no sign when nothing had changed.
- Another connection of the same car maker that INFINITIX CAR cannot read yet is named.

## 0.67.0

- INFINITIX Knob, with firmware 0.4.0 or newer: air conditioners (temperature, cool, heat, fan, on and off), music and amplifiers (volume, play, next, previous, source, name of the song), TV, and scenes and scenarios. Older firmware keeps getting lights, switches and shutters only.
- Everything is still chosen one by one on the knob's own page, up to 12 in all.
- A scene or scenario that touches a door, gate, lock, alarm or anything else a knob may not move is never offered, and neither is a scene that does not say what it moves.
- Technician settings > "INFINITIX knobs": resetting the management code of a knob, for a forgotten code. Takes effect when the knob is connected.

## 0.66.0

- New: BYD cars can be added to INFINITIX CAR, through the BYD Vehicle integration: battery, ranges, fuel of a hybrid, charging, time left, odometer, lock, doors and windows, tires, climate, temperatures, location.
- For a BYD the time shown is the time of the car's own report, because that integration repeats the last reading while the car sleeps.
- The picture follows the car: an uploaded picture, else a supplied picture of that model, else a drawing of its body type (SUV, saloon, hatchback) in its colour. No car is shown with the picture of another model.
- When a car gives one answer for all doors, the page says "nothing reported open" and does not call them closed.
- New design for electric cars, with BYD Seal U EV and Tesla Model Y: no fuel card, a charging card, and for a Tesla asleep or awake, sentry mode, charge limit, seat heating and software. A sleeping Tesla is not woken.
- Garage: all cars on one page, order by dragging or arrows, a main car, a swipe between cars.
- Charging centre: charging now, energy and cost today and this month, a comparison and a history. Measured and estimated energy are kept apart. The history starts when the car is added.
- A car can be shown to chosen people only. Administrators always see it.
- Remote controls are listed as "off in this version". No command can be sent.

## 0.65.0

- New: INFINITIX CAR, a page for the cars of the home. **Off by default.** Technician settings > INFINITIX CAR adds a car in five steps; Chery (Chery Connect, with iPointer) and Tesla (Tesla Fleet, Teslemetry, Tessie) can be added.
- Display only: no command is sent to a car. Every value shows its source and time; a missing one is a word, never a zero, and an old one is marked.
- Overview, status, charging, location and trips, maintenance, energy, alerts; phone, tablet and wall screen; dark and light; a marked demo car.
- Permissions "car" and "car location and trips", off for everybody but administrators. A new notification type "car", off until a person switches it on.

## 0.64.0

- New: the INFINITIX Knob (firmware 0.3.0 or newer) connects straight to this system, without MQTT. Technician settings > Settings > "INFINITIX knobs": a switch, **off by default**, the one-time approval of a new knob by six digits, and removing one.
- What a knob shows is chosen on the knob's own management page: up to 12 lights, switches and shutters. The page gets the list from here.
- Every message is encrypted with a key that only that knob has. A knob can move only the devices chosen for it. Gates, garage doors, doors, locks, alarms, relays and covers whose name says so, and covers without a type (unless marked for the wall panels) are never offered and are refused on every command.
- The address answers only inside the home and never to a web page. Protocol: `docs/KNOB_PROTOCOL.md`.
- 0.63.0 (adding wall panels without a password) is still a separate branch and is not part of this version.

## 0.62.2

- Fixed: adding an ONVIF camera failed on Home Assistant 2026.12 and later ("Schema validation failed at 'name'"). Home Assistant removed the name from its form; INFINITIX now sends only what the form asks for and gives the camera the typed name afterwards.
- Fixed: "Select" on a found camera seemed to do nothing, because the form opened below the visible part of the screen. The screen now goes to the form, and the chosen camera is marked.
- The low resolution streams that Home Assistant disables are no longer added to the room, and a failed network search shows its reason.

## 0.62.1

- Wall panels: gates, garage doors and doors are never sent to the panels, and a command to move one is refused. The same goes for a group that contains one.
- Wall panels: a cover without a type may be a gate, so it is sent only when the technician marks it (Technician settings > Settings).
- Wall panels: the home's location is sent with two decimals (about 1 km) instead of three.
- Wall panels: a switch in the technician settings, **off by default**. A home that already uses panels with 0.62.0 has to turn it on once after this update. Turning it off empties the panels' shutter list, deletes the stored home details from the MQTT broker and stops the clock and the commands. Topics and message structure are unchanged.

## 0.62.0

- INFINITIX wall panels (touch switches): when the home has MQTT, the integration sends the panels the home's location, today's weather, candle lighting and havdalah times, the list of shutters and the time, and carries out open / close / stop of a listed shutter that a panel asks for. Homes without MQTT are not affected. No password or token is sent.

## 0.61.0

- One opening screen instead of three. In a browser: one INFINITIX logo on white with a loading bar, from the first moment until the home is drawn, whatever the computer's own light / dark setting is. In the app: the same logo on dark. The slogan and the fixed 1.8 second wait are gone, so the home appears as soon as it is ready. A home that chose its own opening picture in Settings still sees it for a moment.
- The dashboard now tells the app when the home is drawn (message `infinitix/ready`), so a matching version of the INFINITIX Pro app keeps its own launch screen up until then. Other apps ignore the message.
- Fixed: on Home Assistant 2026.2 the dashboard could not load its device list, and the launch screen kept the original logo.

## 0.60.0

- The technician menu is reorganised by what the technician wants to do: Dashboard, Assets and systems, Users and permissions, Notifications, Voice assistant, Logs and backup, Technician settings. The old "Technical tools" tab is gone because nothing was left in it: the voice assistant settings have their own tab, the activity log and export / import are together in "Logs and backup", and the shopping lists connection moved to "Assets and systems" (it is a setting of the home, not a technician tool). Every card, button and rule is unchanged; only the place moved.

## 0.59.0

- The technician menu has a new entry, "Notifications", after "Users and permissions". It gathers the phone-push services for security alerts and the shopping-list notifications (both moved from Technical tools), a short note that a notification is chosen by the type of sensor and not by a single sensor, and a button that opens "My phone notifications" (the personal screen stays where it was; its old button in Assets and systems was removed so it appears once). The notification rules themselves do not change.

## 0.58.0

- The technician menu has a new entry, "Users and permissions", between "Technical tools" and "Technician settings". It gathers everything about who can do what, in one place and in this order: Permissions and users (moved from Technical tools), Access levels and the technician password (both moved from Technician settings). Nothing else changes: the same buttons, permissions and rules, only the place.

## 0.57.2

- Fixed: in Settings → System → Access levels the buttons (set the senior technician code, sign in, change, remove, manager levels) did nothing. Their internal names clashed with the spaces selector, which swallowed the click. The buttons now have their own names, and a test fails if an access button ever shares a name with an action handled earlier.

## 0.57.1

- New switch in Settings → System, "Open INFINITIX first on every device": it sets the system-wide default dashboard to INFINITIX, so opening the system from a computer's browser lands in INFINITIX and not in the regular dashboard (the Android app already opened INFINITIX). A person who chose another dashboard in their own profile keeps their choice. Turning it off removes only a value that points at INFINITIX. Off by default; needs a system version with a system-wide default dashboard (2025.12 or later), otherwise the screen says so.

## 0.57.0

- Three access levels: regular user, manager and senior technician (INFINITIX staff). A senior technician is whoever enters the **senior technician code**, which is chosen when INFINITIX is installed (an optional step in the installation form, at least 6 characters) and kept only as a salted hash. The code opens the dashboard's ways into the system's advanced settings ("Technician admin" and every link from a screen into them) and the access settings, for 30 minutes of activity.
- Managers keep the technician dashboard and every technician screen. A senior technician can set another administrator to "regular user", which takes the management screens away from that person (Settings → System → Access levels).
- Once a senior technician code exists, the technician password can be set, changed, removed or reset only in senior technician mode (a senior technician resets it without knowing the old one). Wrong codes are limited like the technician password: 5 attempts, then 5 minutes.
- Installations that existed before: no code is set and nothing changes until one is chosen in Settings → System → Access levels.
- This is a separation inside the INFINITIX dashboard and app. It does not change the system's own permissions: an administrator who types the settings address in the browser still gets there.

## 0.56.4

- The "cannot connect" screen (shown when the server cannot be reached) no longer names the other product and is in Hebrew on a Hebrew phone: "אין אפשרות להתחבר ל-INFINITIX. מנסה שוב בעוד N שניות... נסה שוב עכשיו". Only the visible words change; the countdown and the retry button work as before. It is part of the loading-screen switch, so it turns off with it.

## 0.56.3

- Sign-in page: new INFINITIX design, light by day and dark by night (follows the phone). Design tokens as CSS variables, a rounded card with a brand border and soft shadow, rounded fields with a brand focus ring, a pill button with a brand gradient, a soft background, the title "ברוכים הבאים" in Hebrew, and a smart-home picture (house with light, Wi-Fi, camera and lock icons) drawn in the code at the bottom. Small calm animations (logo fade, card rise, floating icons) that stop when the phone asks for reduced motion; the picture is hidden on short screens and never covers the form.
- Colours, radius, shadow, spacing, background and the picture only: the sign-in form, its code and the page layout are the server's own and are not replaced; the original page stays reachable (`?infinitix_original=1`).
- The notice "this lets <app> access your server" now reads "INFINITIX PRO" in Hebrew and English (0.56.2 left the word "Android" in the Hebrew text).

## 0.56.2

- Sign-in page inside the app: the notice "this lets <app> access your server" now names INFINITIX PRO instead of the other product. Only the visible text changes; the sign-in itself, the app's identity towards the server and the fallbacks are untouched.

## 0.56.1
- Sign-in page: the "Open-source licenses" link opens in the same window (in the INFINITIX Pro app a new window showed a black page); the Help link does the same inside the app.

## 0.56.0
- The loading screen that appears right after signing in (and while the app starts) shows the INFINITIX logo instead of the Home Assistant logo and the foundation logo. The page title, tab icon, home-screen title and the store banner of the main page are branded too. Only the start-up markup changes; the application itself is untouched.
- Separate switch "Brand the loading screen" in Settings > Design (administrators); the main switch, `?infinitix_original=1` and the `infinitix_login_off` file turn it off as well. A changed page layout shows the original page.

## 0.55.0
- Sign-in page branding: Home Assistant's sign-in page shows the INFINITIX PRO logo (light and dark), title, tab icon and brand colours, a "Help" link to www.infinitix.co.il, and a link to the open-source licenses. The home-screen name and icons (manifest) are INFINITIX PRO. Signing in itself is not changed.
- Safe by design: any problem, or a changed page layout, shows Home Assistant's own page. Switch in Settings > Design (administrators), `?infinitix_original=1` on the sign-in address, and an emergency file `infinitix_login_off` in the configuration folder. Needs a Home Assistant restart after the update. See `docs/LOGIN_BRAND.md`.

## 0.54.0
- INFINITIX Pro app only: a "Change home address" button in Settings > Design opens the app's address screen.

## 0.53.4
- Start-up: the loading placeholder is now the dark branded screen instead of a light blank page (no white flash).

## 0.53.3
- Fix: choosing the TV picture from the catalog failed on save with "scene needs a kind and a style" (picture ids of 2 letters were refused).

## 0.53.2
- Support for the INFINITIX Pro shell app: its native launch screen is released as soon as INFINITIX is on screen (no effect in browsers or the Home Assistant app).

## 0.53.1
- INFINITIX catalog: 7 new pictures (Shabbat, parking, garden path, display cabinet, LED strip, bathroom mirror, guest toilet) and an "on" picture for the TV.

## 0.53.0
- Settings > Design > light and switch pictures: filter by room (chips with counts), search by name and filter by picture status.

## 0.52.5
- Fix: a picture chosen for a light/switch card was invisible in the Rows layout (zero width). It now has its own width next to the card.

## 0.52.4
- Switch and outlet cards can show a chosen picture too (off/on follows the state). They are listed under Settings → Design → "Light and switch card pictures".

## 0.52.3
- Phone and tablet: the top bar starts below the system status bar and holds the microphone and bell, so they no longer float over the page content (and the logo is no longer under the status icons).

## 0.52.2
- A picture chosen for a light card is shown in compact cards too, and appears on the systems pages right after saving.

## 0.52.1
- INFINITIX catalog: pergola, balcony, ceiling fan, TV (off picture only), bedside lamp, primary bedroom and laundry room, with off/on pictures.

## 0.52.0
- INFINITIX catalog in the picture editor: 5 photos (kitchen island, spotlights, outdoor wall light, stairs, magnetic track), each with an off and an on version. A light card shows the version that matches its state. Choose it from Settings → Design → "Light card pictures" (or any room/scenario picture) → "INFINITIX catalog".

## 0.51.2
- Settings → Design → "Light card pictures" now lists every card shown as a light (including switches used as lights) and shows a note when there are none.

## 0.51.1
- The opening (splash) screen is back to the plain dark screen with the logo; it no longer shows the new default photo. A picture chosen for it in Settings still works.
- Settings → Design → "Light card pictures": every light can get its own picture from the existing catalog or an upload, with the same editor as rooms. Without one the default lamp is shown.

## 0.51.0
- New home design, part 2 (CSS only): glass bottom bar with a glowing active tab, glass weather pill. Off with the "New home design" switch.

## 0.50.0
- New home design (design only): large hero picture with a readable overlay, room tiles with pictures and a glowing active room, glowing active tab. Default pictures for the hero, living room and bedroom; a picture set by the user replaces them.
- Switch "New home design" in the design page (on by default) to go back to the previous look.

## 0.49.0
- Design only: light cards show a lamp picture with a warm bloom when on (dimmed when off); shutter cards show a live window whose blind follows the position, with a percentage. Light/dark aware, respects the animation setting and reduced motion. No behaviour changes.

## 0.48.0
- New animated A/C card: light and dark design, temperature dial with +/- and keyboard, power, modes, fan speeds, collapsible advanced options (swing/preset), banner with status, compact tile for size S.
- Animations follow the real activity (cooling, heating, drying, fan, auto, off, unavailable); respect the animation setting (full/reduced/off) and the system reduced-motion preference; paused when the card is off screen.
- Home Assistant stays the source of truth: changes are debounced and reverted with a message if HA does not confirm.

## 0.47.9
- The close button of the "lit now" and log sheets sits in the top right corner (beside the microphone row on a phone) instead of dropping below the text.

## 0.47.8
- The "lit now" and log sheets on a phone now start below the microphone row, so the title and text are no longer covered by it.

## 0.47.7
- The top bar and the side rail show the real INFINITIX logo (dark-surface variant where needed) instead of text with the infinity sign.
- The microphone and the bell are the same size and use the same colours, taken from the active template (signature: cyan gradient).

## 0.47.6
- Voice: if the audio element fails for any reason the answer is retried through Web Audio, and the screen shows the real reason of the failure.

## 0.47.5
- Voice: new switch "better playback on the phone loudspeaker" (technician: voice assistant, on by default). Experimental fix for answers that are silent on the phone speaker but audible over Bluetooth.

## 0.47.4
- Scenarios: the trigger type is chosen with four cards (title + meaning) instead of a dropdown.
- The voice assistant button (and the bell next to it) now appears on every screen, not only on the home screen.

## 0.47.3
- Scenarios: option names in the "when" step explain themselves, with a short hint under the choice.

## 0.47.2
- Fix: the voice assistant button disappeared after 0.47.0 on homes with a voice configuration saved by an older version.

## 0.47.1
- Scenarios: clearer state wording and a new "any change" trigger mode (one scenario toggles a group on every button press).

## 0.47.0
- Voice: conversation mode, add reminders/tasks/appointments to the secretary, more shopping phrases; three switches in the voice settings.

## 0.46.2
- Picture library: the uploaded pictures are listed from the server disk and are never deleted when a room's picture is replaced or cleared.

## 0.46.1
- The bell sits beside the microphone (same size); "disconnected" wording.

## 0.46.0
- Event log: house events (systems, cameras) and every phone notification with its recipients are saved next to the existing audit trail.

## 0.45.4
- Notification bell with a log of home alerts; the "unavailable devices" chip removed from the dashboard.

## 0.45.3
- Branding: screen texts say INFINITIX instead of Home Assistant / HA (legal credit on the About screen kept).

## 0.45.2
- Home: the "N unavailable" chip opens the list of those devices and the reason.

## 0.45.1
- Home: the status chips are a wrapping grid on phones (no sideways swipe, nothing cut off).

## 0.45.0
- Dashboard: tap the weather chip for a weekly forecast window.

## 0.44.9
- Picture gallery: the pictures you uploaded appear first.

## 0.44.8
- Personal scenarios are edited from Settings → Design → My home editing (no ✎ on the dashboard).
- Picture editor: reuse pictures you already uploaded.

## 0.44.7
- Dashboard: the pencil buttons on tiles are removed; pictures are changed from Settings → Design.
- Pictures: the server verifies the files after saving and reports an explicit error when the storage folder cannot be written.

## 0.44.6
- Voice: the "reading aloud is not available" note now shows the error code from the pipeline.

## 0.44.5
- Voice: spoken answers also play through Web Audio when the browser or the Home Assistant app refuses `<audio>`.

## 0.44.4
- Voice: the spoken answer is no longer blocked by the browser's autoplay rule (audio unlocked by the tap that starts listening).

## 0.44.3
- Voice: after an action the app confirms what was done ("בוצע: אור מטבח"), also spoken, when Home Assistant's agent answers without text.

## 0.44.2
- Voice: when the selected Assist pipeline has no speech-to-text, the browser recogniser is used instead of a generic error.

## 0.44.1
- Voice panel: solid background (no see-through in glass templates).
- Voice errors without a known text now show their code, to make diagnosis possible.

## 0.44.0
- Dashboard management is removed (screen, commands, runtime in the app). Saved dashboard data is left untouched on disk.
- Device groups and toggle in scenarios are unchanged.

## 0.43.1
- Technician screen: "ניהול דשבורדים" is the only entry for dashboards and kiosk reset (the separate kiosk tile is removed).
- A restored draft has the same shape as before, so an older version saving it changes nothing.

## 0.43.0
- Dashboards, stage D: version history inside the dashboard editor. Save a version by name, protect up to 3 versions (kept by clean-up, cannot be deleted), rename or add a note, delete a regular version, preview an older version.
- Restore always goes through a draft: a restore point of what is live (and of an open draft) is saved first, the old version lands in the draft only, and nothing is published until you preview and publish separately. Replaced pictures are listed and are not restored.
- All version actions are checked on the server (administrator + technician login) and written to the audit log.

## 0.42.0
- Scenarios: "toggle" for lights, switches, fans and input_booleans, and device groups (turn all on / all off / toggle). A group toggle turns everything off when anything is on, otherwise everything on.
- Groups appear as tiles on the home screen (with "3 of 5 on" and what a press will do), with a server-enforced confirmation when needed and a result summary (succeeded / failed / skipped).
- Devices can be marked "not for groups" (fridge, server, router...); locks, alarms, covers, climate, media and similar are never allowed.
- Everything new is stored in its own file and is OFF by default (technician screen → "קבוצות מכשירים"). A "prepare for downgrade" tool makes a full backup first. The wall-switch-to-wall-switch trigger is not part of this release.

## 0.41.0
- Dashboards stage C: per-browser device registry (random id, short id shown), assignment of a published dashboard to a device, user or role, kiosk/locked option, explicit transfer to a new device, remote kiosk recovery, preview ("תצוגה מקדימה"), and applying the published dashboard (theme, tab order/names/icons/hidden views, start screen, hide navigation).
- New server flag `dashboards_runtime_enabled` (OFF after update): until an administrator turns it on under "ניהול דשבורדים → הפעלה" the app looks exactly as before.

## 0.40.1
- Scenario builder: the safety note now says a scenario can arm an alarm (it still cannot disarm, unlock or open gates).

## 0.40.0
- Dashboards, stage B: technician screen "ניהול דשבורדים" (create, duplicate, rename, default dashboard, soft delete, built-in views editor with order / name / icon / show-hide / default view, draft autosave and explicit publish with a backup of the previous version). New WebSocket commands `infinitix/dashboards/create|update|set_default|delete|draft_save|draft_discard|publish`. No change for the household yet.

## 0.39.0
- Dashboards, stage A (no visible change): a separate store `.storage/infinitix.dashboards` with a default dashboard built from the current settings and a protected first version; safe, repeatable migration with a backup; resolve logic and read-only WebSocket commands (`infinitix/dashboards/resolve|status|list|get|versions|assignments`). `infinitix.config` is not changed.

## 0.38.3
- Disarming the alarm from the app asks for the phone's fingerprint, face or screen lock (WebAuthn). Technician setting: on/off, and what to do on a device that cannot verify (allow = default, or block).

## 0.38.2
- Scenarios: alarm panels now appear in the device list with the actions arm away / arm home / arm night. Never disarm; no alarm code is stored (a panel that needs a code to arm reports a failed step).

## 0.38.1
- New technician screen "History health" (also a tile on the technician dashboard): Recorder state, days of history, first/last record, entities without history, unavailable entities, sensors unsuitable for long-term statistics (device_class / state_class / unit), "Check again".
- Energy pages check the Recorder on load. When it is off: a Hebrew how-to-enable screen, charts/comparisons/forecasts/habits switched off, real-time actions unaffected. Habits are only shown after 10 days of history, with a progress bar before that.

## 0.38.0
- Energy management overview rebuilt (stage 1 of 6): date range (today, yesterday, 7 days, 30 days, month, custom), KPIs (now, used, cost, month cost, end-of-month forecast, change vs previous period and vs last month, active power sensors), charts (today vs yesterday by hour with peak hour, last 7 days, selected range, month vs last month, top 5 consumers, split by category), skeleton loading, empty state with a link to Home Assistant's Energy settings, manual choice of energy/power sensors and consumer categories (stored on the server), last tab remembered.

## 0.37.4
- Energy management is now opened from the technician dashboard; the button was removed from the main Energy page.

## 0.37.3
- Technician settings: the side menu stays visible inside the setup wizard.
- The "Manage the home" group was removed from the side menu; its tools live on the technician dashboard (new "Edit mode" tile).

## 0.37.2
- Manage entities: the arrow is now a text button "Details" / "Hide details"; the icon field in the expanded row is a picture grid instead of a typed mdi: name.

## 0.37.1
- Settings: removed the duplicate "Manage systems and assign components" button (it opened the same screen as Manage entities).

## 0.37.0
- Manage entities redesigned: search on top, filters behind a button with removable chips, New tab, expandable rows (name/room/icon/favorite), floating bulk bar with bulk card type and "select everything shown"; unavailable marked entities appear as Inactive. All three stages shipped in one version.

## 0.36.1

### Added
- Manage entities: an "Active / Inactive / All" switch above the list, with counts. Active is an entity that is marked and usable; everything else (not marked, switched off, or disabled in Home Assistant) is inactive and has its own list. The page opens on Active (or on All while nothing is marked yet). Marking an entity moves it to Active at once, switching it off moves it to Inactive, with a short message. Replaces the "only included" tick box.

## 0.36.0

### Fixed
- Energy guard and habit learning did not work for lights that Home Assistant exposes as switches (LANBON panels, relays). A switch that has a light card in INFINITIX is now treated as a light: it is watched, switched off with its own domain service, learned from, and can be excluded or given watts.

### Added
- Guard status line on the "Forgotten lights" tab: whether it is on, how many lights it watches, how many are on, the one on the longest, how many rooms have a presence sensor and how many are waiting for an answer. Makes it visible why nothing happened.
- Manage entities saves by itself: every change is saved about a second and a half later, the bar at the top stays visible while scrolling and shows "Saving… / Saved automatically", a failed save is retried, and "Done" saves what is left and returns. The Save and Cancel buttons are gone.

### Changed (screen freezes)
- Updates from Home Assistant are refreshed at most about eight times a second (they came on every state change of the house).
- The page background and browser colour are repainted only when the look changed, not on every update.
- The property map updates its tiles, activity list and pins in place instead of waiting for a redraw.
- The device now records screen stalls longer than 200 ms (page, time, length); the technician dashboard shows them. This is for finding the cause of the occasional freeze; the cause itself has not been reproduced.

## 0.35.0

### Added
- Energy management page (System settings → "Energy management"; also a button on the energy page). Administrators with the technician login. Four tabs:
  - Overview: live power by device, consumption today / last 7 days / this month and its cost, read from the grid sources of the Home Assistant Energy dashboard; the lights that are on now with an estimated power and cost per hour when watts are entered.
  - Forgotten lights: all guard settings in one place (moved here), including the push switch.
  - Habits: each light learns how long it is usually on (after 10 finished sessions) and its warning time becomes 1.5 times the 90th percentile, at least 15 minutes. Sessions that the guard ended itself are not counted. A table shows what was learned, with reset per light or for all. Can be switched off.
  - Tariff: one price per kWh and currency, and the power in watts of each light (used only for estimates).
- New commands `infinitix/energy/get`, `tariff_set`, `learn_reset` (administrator + technician unlock); the learned data and tariff are hidden from non-managers and kept across general config saves.

## 0.34.0

### Added
- Phone push for the energy guard. When a light is waiting to be turned off, people who switched on the new notification "Forgotten light" (My notifications) get a message in the Home Assistant app with two buttons, "Turn off" and "Keep on". The same answers as the pop-up apply, and the message is cleared from the phone when the light is handled anywhere else. A switch on the energy page turns the push on or off.
- New personal notification category `energy` (off for everybody until they choose it; rules, schedule and cooldown of "My notifications" apply).

## 0.33.0

### Added
- Energy guard for forgotten lights. A light that has been on longer than a set time in an empty room makes a pop-up appear on every open INFINITIX screen ("turn off now" / "keep on"), with a countdown. If nobody answers, the light is turned off automatically. "Keep on" postpones the question (60 minutes by default).
- A room with a motion, occupancy or presence sensor counts as empty when the sensor saw nobody for that long; a room without a sensor is judged by how long the light has been on. Somebody coming back cancels the pop-up.
- Settings on the energy page (administrators): on/off, warn after, grace time, length of "keep on", and lights that must never be turned off. **Off by default.**
- New commands `infinitix/energy_guard/subscribe`, `respond` (any signed-in user), `get` and `set` (administrator + technician unlock). Only lights are ever switched off; automatic and manual switch-offs are written to the audit log.

## 0.32.0

### Added
- New design template "INFINITIX PRO" (Design page, household or personal): the home screen becomes the property map, in a navy glass look that is always dark. Other screens and cards follow the same colours.
- Map management on the Design page: a picture for each floor (upload or replace), the automatic drawing when there is none, and a button that opens the map in edit mode.
- In edit mode the map page has an upload / replace button for the map picture in either tab. A floor that has a picture opens on it by default.
- More devices can be dragged onto the map: switches, sockets and fans, besides lights, blinds, cameras, air conditioning and locks.

## 0.31.1

### Changed
- Property map: the six quick tiles now use the INFINITIX PRO pictures (lighting, shutters, cameras, climate, scenes, alarm) with a glass card, a cyan glow when active, a dimmed look when idle and a grey look when every device is unavailable. Sizes follow the screen (84, 64, 52 px). If a picture is missing the tile shows its MDI icon.
- The pictures ship inside the integration (`frontend/brand/dashboard/`, 288 px copies with their transparency kept), so they work offline and need no `www` folder.

## 0.31.0

### Added
- Property map: a new page (More menu → "Property map") with the INFINITIX PRO layout. Header with a greeting to the signed-in
  user, clock, Hebrew and Gregorian date and weather; six quick tiles on the right (lights, blinds, cameras, air conditioning,
  scenarios, alarm) that open the matching page; a recent-activity list; the map in the middle with a zone filter, zoom and floor
  tabs; a panel for the selected room.
- Two ways to show a floor: an automatic drawing made from its rooms, or your own plan picture (tab "Home plan"). The picture
  can be replaced at any time with the picture editor.
- An administrator with the technician login can place devices on the map by dragging them from a tray (lights, blinds,
  cameras, air conditioning, locks), move them, remove them, and turn a camera's direction. Everyone signed in sees the map;
  a tap opens a small panel to switch a light, open or close a blind, or open a camera view.
- New command `infinitix/propmap/set` (administrator + technician unlock). Plan pictures use the key `map:<floor>`.

## 0.30.1

### Added
- LANBON panels (L8, L10): the add-devices page has a LANBON section with the state of each panel (connected, not
  responding, new token needed), entity counts and links to add or manage it in Home Assistant. LANBON devices are listed and
  can be named and put in a room like Matter and Zigbee devices. The technician dashboard shows a warning when a panel
  is not responding or its token was rejected. The panel token is typed only in Home Assistant's own flow.
  See `docs/LANBON_HE.md`. Not tested against a real panel.

## 0.30.0

### Added
- Three new design templates: **Soft** (warm sand, brown action buttons, green status), **Glass** (bright translucent glass,
  always light) and **Obsidian** (black glass with an amber glow, always dark). Designed after the owner's reference renders,
  drawn in CSS; no images were copied.
- A wide action button on light, switch, outlet and fan cards (shown by the three new templates), a status pill with a dot,
  a "Sending…" state until Home Assistant answers, and a feminine state word with the brightness for lights.
- "My display and design" block on the design page: card size, density, corner radius, shadow, text size, animations in
  three levels (normal / reduced / off), high contrast and large controls, with a sample card that follows each change.
  Values are personal, clamped by the server and stored per user.

## 0.29.2

### Fixed
- The version number shown in Settings could stay old: the browser code had its own copy that no check covered.
  It now follows the backend version (panel config); the repository test also compares the fallback copy in
  `frontend/js/settings.js` with `VERSION`. The release steps list all four places.
- Catch-up after a restart: a failing scenario no longer stops the remaining catch-ups; a catch-up that was refused
  (day, Shabbat or condition) is written to the audit log as `scenario_catchup_skipped` instead of as a catch-up,
  and the log line counts only scenarios that really ran. Two new tests (16 in the file).

## 0.29.1 + catch-up (previously "Unreleased")

### Added
- Scenario catch-up after a restart. When Home Assistant starts, a scheduled scenario (time, sunrise/sunset,
  candle lighting) whose time passed less than 15 minutes ago and has no run recorded since then runs once, late,
  with the usual day / Shabbat / condition checks. Missed runs are applied oldest first (each device ends in the
  latest state); two runs due in the same minute that set one device differently are both left out
  (`catchup_conflict`). A passed havdalah cannot be known and is not caught up. Not run on an integration reload.
  Each catch-up is in the scenario's last run ("caught up after a restart") and in the audit log
  (`scenario_catchup`, `scenario_catchup_conflict`). Labels in Hebrew, English and Russian.
  Replaces the 0.4 recovery lost in `6b76e57`, rewritten on the current code (no schema change).
- `tests/test_scenario_catchup.py` (14 tests).

### Fixed
- Test suite: `tests/test_v4.py` and `tests/test_brands_alarms.py` could not be imported (they test code that was
  replaced or lost in later uploads), which stopped the whole pytest run. Moved to `tests/legacy/` with an explanation;
  they are reported as not run.
- Test suite: `test_alarm_flows` and `test_music_assistant_flow_relay_and_admin_only` failed with `flow_failed` because
  `pyrisco` and `music-assistant-client` were not installed. Added to `requirements_test.txt`.

### Added
- `LICENSE` (Apache License 2.0) and `NOTICE` (trademark and attribution).
- `AGENTS.md` (working rules), `VERSION`, `CHANGELOG.md`, `SECURITY.md`, `LICENSES.md`, `THIRD_PARTY_NOTICES.md` (root), `Makefile`.
- `docs/dependency-inventory.json`, `docs/UPDATE_POLICY_HE.md`, `docs/RELEASE_CHECKLIST_HE.md`,
  `docs/TECHNICIAN_GUIDE_HE.md` (draft), `docs/RECOVERY_HE.md` (draft); INFINITIX PRO layers in `docs/ARCHITECTURE.md`.
- `tests/test_repo_hygiene.py`: version consistency, JSON validity, translation key parity, secret patterns.
- `.github/workflows/validate.yml`: pytest, node tests and a ruff syntax check on every push and pull request.

### Changed
- `.github/workflows/release.yml` runs only when started by hand (Actions → Release → Run workflow) and refuses to
  publish when `VERSION` and `manifest.json` disagree.
- `tools/live_e2e/tok.py` reads the sandbox password from `INFINITIX_E2E_PASSWORD` instead of the source code.

## 0.29.1 and earlier

See `docs/TEST_REPORT.md` and the Git history.
