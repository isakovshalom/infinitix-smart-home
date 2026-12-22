# INFINITIX PRO sign-in page and loading screen (0.55.0, 0.56.0)

What changes: Home Assistant's sign-in page (`/auth/authorize`) shows the INFINITIX PRO logo, title, tab icon, brand colours and a Help link to the support site. The home-screen name and icons (`/manifest.json`) are INFINITIX PRO. Signing in, passwords and security are not touched: the page's own scripts do the sign-in.

How it works: the page is a static file that Home Assistant serves before any dashboard code runs, so a theme or extra module cannot change it. The integration wraps the handler of that one route. It reads Home Assistant's own page when asked, swaps the title, icon and logo, adds the colours, re-points the Help link and adds a link to the open-source licenses. No Home Assistant file is edited, so an update cannot overwrite anything.

Safety:
- Any error, or a page layout the integration does not recognise, serves the original page (a warning is written to the log).
- `/auth/authorize?infinitix_original=1` always shows the original page.
- A file named `infinitix_login_off` in the configuration folder switches branding off without signing in.
- Settings > Design (administrators): switch, status, Help address (empty hides the link).

Install: back up fully first. Update through HACS, restart Home Assistant (the route is wrapped while it starts), open the sign-in page in a private window.

Undo: switch it off in Settings > Design, or create `infinitix_login_off`, or remove the integration and restart.

After every Home Assistant update: open the sign-in page in a private window; Settings > Design shows a warning when the layout changed. The automated test `tests/test_login_brand.py` also checks the page of the installed frontend.

Credits: Home Assistant is open source (Apache-2.0). The sign-in page links to its list of licenses at `/static/third-party-licenses.txt`; the About page keeps the credit.

## Loading screen (0.56.0)

The loading screen shown after signing in is static markup at the top of Home Assistant's main page. The integration wraps the handler of the main page, replaces that markup (logo, title, icons, store banner) in the response and leaves the application untouched. It has its own switch ("Brand the loading screen"); the main switch, `?infinitix_original=1` and the `infinitix_login_off` file turn it off too. A changed layout shows the original page and logs a warning.
