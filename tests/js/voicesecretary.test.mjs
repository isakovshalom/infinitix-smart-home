import test from "node:test";
import assert from "node:assert/strict";
import { secretaryVoiceIntent } from "../../custom_components/infinitix/frontend/js/voicesecretary.js";
import { parseRequest } from "../../custom_components/infinitix/frontend/js/secretary_parse.js";
import { shoppingVoiceIntent } from "../../custom_components/infinitix/frontend/js/shoptext.js";

const NAMES = ["רוני"];
test("a spoken reminder becomes a task with date and time", () => {
  const i = secretaryVoiceIntent("רוני תזכיר לי מחר בשעה 8 להתקשר לרופא", NAMES);
  assert.equal(i.kind, "remind");
  const [d] = parseRequest(i.text, "2026-12-21");
  assert.deepEqual([d.kind, d.title, d.date, d.time], ["task", "להתקשר לרופא", "2026-12-22", "08:00"]);
});
test("add a task / an appointment to the secretary", () => {
  const t = secretaryVoiceIntent("תוסיף משימה לשלם חשבון חשמל", []);
  assert.equal(t.kind, "task");
  assert.equal(parseRequest(t.text, "2026-12-21")[0].title, "לשלם חשבון חשמל");
  const m = secretaryVoiceIntent("תקבע פגישה עם השרברב ביום שלישי", []);
  assert.equal(m.kind, "event");
  const [d] = parseRequest(m.text, "2026-12-21");
  assert.equal(d.kind, "event");
  assert.equal(d.date, "2026-12-22");
  assert.ok(d.title.includes("שרברב"));
  assert.equal(secretaryVoiceIntent("תוסיף למזכירה לקנות מתנה", []).kind, "task");
});
test("questions and device commands are not taken for the secretary", () => {
  for (const s of ["מה יש לי במשימות", "תדליק את האור במטבח", "תכבה את המזגן", "כמה משימות יש לי היום", "מה המצב בבית"]) assert.equal(secretaryVoiceIntent(s, []), null, s);
});
test("more ways to say add to the shopping list", () => {
  for (const s of ["תרשום חלב ולחם ברשימת הקניות", "תכתוב חלב ברשימת קניות", "תוסיף לי חלב לרשימת הקניות שלי", "רוני תוסיף עגבניות לקניות"]) assert.ok(shoppingVoiceIntent(s, NAMES), s);
  assert.equal(shoppingVoiceIntent("תדליק את האור", NAMES), null);
});
