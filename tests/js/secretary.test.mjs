// Smart secretary (0.24.0): repeats, my-day lists, reminders and the month grid.
import test from "node:test";
import assert from "node:assert/strict";
import { occurs, nextOccurrence, dayBuckets, dueReminders, monthCells, shift, nowIn, conflicts, occurrences, groupOf } from "../../custom_components/infinitix/frontend/js/secretary_logic.js";

const it = (o) => ({ id: "x", kind: "event", title: "t", date: "2026-12-01", time: "", end: "", repeat: "none", lead: 0, status: "open", completions: [], ...o });

test("repeats", () => {
  assert.ok(occurs(it({ repeat: "daily" }), "2026-12-09"));
  assert.ok(!occurs(it({ repeat: "daily" }), "2026-11-30"));            // never before the start date
  assert.ok(occurs(it({ repeat: "weekly" }), "2026-12-15") && !occurs(it({ repeat: "weekly" }), "2026-12-16"));
  assert.ok(occurs(it({ repeat: "monthly" }), "2027-03-01"));
  assert.ok(occurs(it({ repeat: "yearly", date: "2020-02-29" }), "2028-02-29"));
  assert.ok(occurs(it({ repeat: "hebrew", date: "2026-12-10" }), "2026-12-10"));  // 30 Kislev 5787 on its own day
  assert.ok(!occurs(it({ repeat: "none" }), "2026-12-02"));
});

test("next occurrence", () => {
  assert.equal(nextOccurrence(it({ repeat: "weekly" }), "2026-12-02"), "2026-12-08");
  assert.equal(nextOccurrence(it({ repeat: "none" }), "2026-12-02"), "");
  assert.equal(nextOccurrence(it({ date: "" }), "2026-12-02"), "");
});

test("my day: overdue tasks, today, week, undated", () => {
  const items = [
    it({ id: "a", kind: "task", date: "2026-12-08" }),                         // overdue
    it({ id: "b", kind: "doctor", date: "2026-12-10", time: "09:00" }),         // today
    it({ id: "c", kind: "event", date: "2026-12-13" }),                         // this week
    it({ id: "d", kind: "task", date: "" }),                                    // no date
    it({ id: "e", kind: "task", date: "2026-12-07", status: "done" }),          // done: not overdue
    it({ id: "f", kind: "contact", date: "2026-12-10" }),                       // contacts are not part of a day
  ];
  const b = dayBuckets(items, "2026-12-10", "10:00");
  assert.deepEqual(b.overdue.map((r) => r.item.id), ["a"]);
  assert.deepEqual(b.today.map((r) => r.item.id), ["b"]);
  assert.deepEqual(b.week.map((r) => r.item.id), ["c"]);
  assert.deepEqual(b.undated.map((i) => i.id), ["d"]);
});

test("reminders fire only inside the lead time", () => {
  const item = it({ id: "r", date: "2026-12-10", time: "10:00", lead: 60 });
  assert.equal(dueReminders([item], "2026-12-10", "08:00").length, 0);
  assert.equal(dueReminders([item], "2026-12-10", "09:30").length, 1);
  assert.equal(dueReminders([item], "2026-12-10", "10:30").length, 0);       // already started
  assert.equal(dueReminders([{ ...item, completions: [], status: "canceled" }], "2026-12-10", "09:30").length, 0);
  const rep = it({ id: "d", date: "2026-12-01", time: "07:00", lead: 60, repeat: "daily", completions: ["2026-12-11"] });
  assert.equal(dueReminders([rep], "2026-12-10", "23:30").length, 0);         // tomorrow 07:00 is 7.5 h away
  const night = { ...rep, time: "00:30", completions: [] };
  assert.equal(dueReminders([night], "2026-12-10", "23:50").length, 1);        // crosses midnight
  assert.equal(dueReminders([night], "2026-12-10", "23:50")[0].day, "2026-12-11");
  assert.equal(dueReminders([{ ...night, completions: ["2026-12-11"] }], "2026-12-10", "23:50").length, 0);   // that day is already ticked
});

test("month grid is whole Sunday-first weeks", () => {
  const c = monthCells(2026, 11);   // December 2026 starts on a Tuesday
  assert.equal(c.length % 7, 0);
  assert.equal(c.indexOf("2026-12-01"), 2);
  assert.equal(c.filter(Boolean).length, 31);
});

test("helpers", () => {
  assert.equal(shift("2026-12-31", 1), "2027-01-01");
  assert.match(nowIn("Asia/Jerusalem", new Date("2026-12-10T22:30:00Z")).date, /^2026-12-1[01]$/);
  assert.equal(groupOf("pickup"), "calendar");
  const rows = occurrences([it({ id: "1", time: "10:00", end: "11:00", date: "2026-12-10" }), it({ id: "2", time: "10:30", end: "11:30", date: "2026-12-10" })], "2026-12-10", 1);
  assert.deepEqual([...conflicts(rows)].sort(), ["1", "2"]);
});

import { holidayKey, isShabbat } from "../../custom_components/infinitix/frontend/js/secretary_logic.js";
import { parseICS, buildICS, parseStamp } from "../../custom_components/infinitix/frontend/js/ics.js";

test("holidays follow the Hebrew calendar", () => {
  assert.equal(holidayKey("2026-09-12"), "rosh_hashana");
  assert.equal(holidayKey("2026-09-21"), "yom_kippur");
  assert.equal(holidayKey("2027-03-23"), "purim");         // 14 Adar II (a leap year)
  assert.equal(holidayKey("2027-04-22"), "pesach");
  assert.equal(holidayKey("2026-12-04"), "");              // 24 Kislev is the eve, not yet a holiday day
  assert.equal(holidayKey("2026-12-05"), "hanukkah");      // 25 Kislev
  assert.equal(holidayKey("2026-12-10"), "hanukkah"); assert.equal(holidayKey("2026-12-12"), "hanukkah"); assert.equal(holidayKey("2026-12-13"), "");   // Kislev 5787 has 30 days: the 8th day is 2 Tevet assert.equal(holidayKey("2026-12-14"), "");
  assert.ok(isShabbat("2026-12-12") && !isShabbat("2026-12-11"));
});

test("reading a calendar file", () => {
  const ics = ["BEGIN:VCALENDAR", "BEGIN:VEVENT", "SUMMARY:Dentist\\, Dr. Levi", "DTSTART:20261220T080000Z", "DTEND:20261220T090000Z", "LOCATION:Clinic", "DESCRIPTION:Bring the\\nforms", "END:VEVENT",
    "BEGIN:VEVENT", "SUMMARY:Birthday", "DTSTART;VALUE=DATE:20270105", "RRULE:FREQ=YEARLY", "END:VEVENT",
    "BEGIN:VEVENT", "SUMMARY:Every two weeks", "DTSTART:20261201T100000", "RRULE:FREQ=WEEKLY;INTERVAL=2", "END:VEVENT",
    "BEGIN:VEVENT", "SUMMARY:No start", "END:VEVENT",
    "BEGIN:VEVENT", "SUMMARY:Cancelled", "DTSTART:20261201", "STATUS:CANCELLED", "END:VEVENT",
    "BEGIN:VEVENT", "SUMMARY:Long", " title continues", "DTSTART:20261202T180000", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const { items, skipped } = parseICS(ics, "Asia/Jerusalem");
  assert.equal(items.length, 3);
  assert.equal(skipped, 3);                                    // two-weekly repeat, no start, cancelled
  assert.deepEqual([items[0].title, items[0].date, items[0].time, items[0].end, items[0].place], ["Dentist, Dr. Levi", "2026-12-20", "10:00", "11:00", "Clinic"]);   // UTC -> Israel winter time
  assert.equal(items[0].note, "Bring the\nforms");
  assert.deepEqual([items[1].date, items[1].time, items[1].repeat], ["2027-01-05", "", "yearly"]);
  assert.equal(items[2].title, "Longtitle continues");        // a folded line is joined (the leading space is the fold)
  assert.equal(parseStamp("20261331"), null);
  assert.equal(parseStamp("20260230"), null);
});

test("writing a calendar file, and reading it back", () => {
  const src = [{ id: "a1", title: "Meeting; with, commas", date: "2026-12-10", time: "09:00", end: "10:00", place: "Office", note: "line1\nline2", repeat: "weekly" },
    { id: "b2", title: "Anniversary", date: "2027-02-01", time: "", repeat: "hebrew" }, { id: "c3", title: "", date: "2026-12-10" }, { id: "d4", title: "No date", date: "" }];
  const text = buildICS(src, { now: new Date("2026-12-10T10:00:00Z") });
  assert.ok(text.startsWith("BEGIN:VCALENDAR\r\n") && text.endsWith("END:VCALENDAR\r\n"));
  assert.equal((text.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.ok(text.split("\r\n").every((l) => l.length <= 75));
  assert.ok(!/RRULE:FREQ=YEARLY/.test(text.split("Anniversary")[1] || ""));   // Hebrew repeat is not exported as a Gregorian one
  const back = parseICS(text, "Asia/Jerusalem").items;
  assert.deepEqual([back[0].title, back[0].time, back[0].end, back[0].repeat, back[0].note], ["Meeting; with, commas", "09:00", "10:00", "weekly", "line1\nline2"]);
  assert.deepEqual([back[1].date, back[1].time], ["2027-02-01", ""]);
});
