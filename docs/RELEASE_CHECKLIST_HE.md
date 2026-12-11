# רשימת בדיקה לפני שחרור גרסה

סמן כל סעיף רק אחרי שבוצע בפועל. בדיקה שלא רצה נרשמת "לא רץ", לא "עבר".

## קוד וגרסה
- [ ] `VERSION`, `manifest.json`, `FRONTEND_VERSION` ב-`const.py` ו-`FRONTEND_VERSION` ב-`frontend/js/settings.js` זהים (`make test` בודק את כולם).
- [ ] רשומה בגרסה החדשה ב-`CHANGELOG.md` ופרק בגרסה ב-`docs/TEST_REPORT.md`.
- [ ] אין סודות, סיסמאות, טוקנים, כתובות RTSP עם פרטי גישה או נתוני לקוח בקוד (`tests/test_repo_hygiene.py`).

## בדיקות אוטומטיות
- [ ] `make test` – pytest ובדיקות JS עברו. רשום את המספרים.
- [ ] ה-workflow `Validate` ב-GitHub ירוק על הקומיט שמשוחרר.

## בדיקות ידניות (Home Assistant אמיתי)
- [ ] התקנה נקייה: האינטגרציה נטענת, האשף נפתח, אין שגיאות `infinitix` ב-Logs.
- [ ] שדרוג מהגרסה הקודמת: ההגדרות נשמרו.
- [ ] עברית RTL ואנגלית LTR, בטלפון, טאבלט ומחשב.
- [ ] משתמש רגיל לא רואה הגדרות טכנאי.

## שחרור
- [ ] אישור בעלים לשחרור.
- [ ] GitHub ← Actions ← Release ← Run workflow (השחרור ידני; ה-workflow נעצר אם הגרסאות לא תואמות).
- [ ] בדיקה שה-ZIP שבשחרור נפתח ל-`custom_components/infinitix/manifest.json`.
