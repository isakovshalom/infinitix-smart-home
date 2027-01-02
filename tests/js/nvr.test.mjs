import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../../custom_components/infinitix/frontend/js/nvrlogic.js";
import { NVR_STRINGS } from "../../custom_components/infinitix/frontend/js/i18n_nvr.js";
import { NVR_CSS } from "../../custom_components/infinitix/frontend/js/nvrstyles.js";
import { makeT } from "../../custom_components/infinitix/frontend/js/i18n.js";
import { LivePlayer } from "../../custom_components/infinitix/frontend/js/nvrlive.js";

const t = makeT("he"), cams = ["a", "b", "c", "d", "e"].map((id) => ({ id, name: id }));

test("the three languages have the same keys and placeholders", () => {
  const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const l of ["en", "ru"]) for (const k in NVR_STRINGS.he) assert.equal(ph(NVR_STRINGS[l][k] ?? "missing"), ph(NVR_STRINGS.he[k]), `${l}.${k}`);
});
test("a saved order survives cameras that come and go", () => {
  assert.deepEqual(L.ordered(cams, ["c", "gone", "a"]).map((c) => c.id), ["c", "a", "b", "d", "e"]);
  assert.deepEqual(L.ordered(cams).map((c) => c.id), ["a", "b", "c", "d", "e"]);
});
test("dropping a camera on another swaps the two and moves nobody else", () => {
  assert.deepEqual(L.swapped(["a", "b", "c", "d"], "a", "d"), ["d", "b", "c", "a"]);
  assert.deepEqual(L.swapped(["a", "b"], "a", "x"), ["a", "b"]);
});
test("screens of 1, 4, 8 and 16", () => {
  assert.deepEqual(L.LAYOUTS, [1, 4, 8, 16]); assert.equal(L.pages(5, 4), 2); assert.equal(L.pages(0, 4), 1); assert.deepEqual(L.pageOf(cams, 4, 1).map((c) => c.id), ["e"]);
});
test("the light: a name when known, blue, red and green, and one thin line", () => {
  assert.equal(L.lightText(t, { kind: "person", label: "person", name: "Dana" }), "Dana"); assert.equal(L.lightText(t, { kind: "person", label: "person", name: "" }), "אדם");
  assert.equal(L.lightText(t, { kind: "motion", label: "", name: "" }), "תנועה"); assert.equal(L.lightText(t, { kind: "object", label: "garden_gnome", name: "" }), "garden gnome"); assert.equal(L.lightText(t, null), "");
  for (const k of L.KINDS) assert.match(NVR_CSS, new RegExp(`data-kind=${k}\\]`)); assert.match(NVR_CSS, /0 0 0 1\.5px var\(--k/);
});
test("a day, also when the clock changes", () => {
  const d = L.dayOf(new Date(2026, 5, 10, 15, 30) / 1000); assert.equal(d.end - d.start, 86400); assert.equal(L.isoDay(d.start), "2026-06-10"); assert.equal(L.isoDay(L.moveDay(d.start, -10)), "2026-05-31");
  for (let i = 0; i < 400; i++) { const x = L.dayOf(new Date(2026, 0, 1 + i, 12) / 1000); assert.ok([82800, 86400, 90000].includes(x.end - x.start)); }
});
test("the calendar starts with the right weekday", () => {
  const c = L.monthCells(2027, 0, 0); assert.equal(c.indexOf(1), 5); assert.equal(c[c.length - 1], 31); assert.equal(L.monthCells(2027, 0, 1).indexOf(1), 4);   // 1 January 2027 is a Friday
});
test("the timeline keeps the moment in view and stays inside the day", () => {
  const day = { start: 0, end: 86400 };
});
test("a video with a hole still shows the right time", () => {
  const p = [[100, 130, 30], [300, 315, 15]];
  assert.equal(L.clockAt(p, 10), 110); assert.equal(L.clockAt(p, 35), 305); assert.equal(L.clockAt(p, 99), 315); assert.equal(L.videoAt(p, 305), 35); assert.equal(L.videoAt(p, 200), null);
  for (const v of [0.5, 12, 29, 31, 44]) assert.ok(Math.abs(L.videoAt(p, L.clockAt(p, v)) - v) < 1e-9);
});
test("playing goes on after a hole, and ends at the end", () => {
  assert.equal(L.recordedFrom([[100, 200]], 50, 999), 50); assert.equal(L.recordedFrom([[100, 200], [200, 300]], 150, 999), 301); assert.equal(L.recordedFrom([[100, 999]], 150, 999), null);
});
test("the log follows the player", () => {
  const e = [{ id: 1, camera: "a", label: "person", start: 500, end: 520 }, { id: 2, camera: "b", label: "car", start: 300, end: null }, { id: 3, camera: "a", label: "dog", start: 100, end: 110 }];
  assert.equal(L.eventAt(e, "a", 497).id, 1); assert.equal(L.eventAt(e, "a", 300), undefined); assert.equal(L.nextEvent(e, "a", 200, 1), 495); assert.equal(L.nextEvent(e, "a", 200, -1), 95); assert.equal(L.nextEvent(e, "a", 495, 1), undefined);
  assert.equal(L.kindOf(e[0]), "person"); assert.equal(L.kindOf(e[1]), "object");
});
test("an unknown person is called unknown", () => assert.equal(L.title(t, { label: "person", name: "" }), "אדם לא מזוהה"));
test("without MSE the picture stays, nothing throws", async () => {
  const seen = []; const p = new LivePlayer({ pause() {}, removeAttribute() {}, load() {} }, async () => "ws://x", (s) => seen.push(s)); p.start(); p.stop(); assert.deepEqual(seen, ["still"]);
});

test("a scenario builder offers nothing that opens a gate", async () => {
  const { safeOps } = await import("../../custom_components/infinitix/frontend/js/scenarios.js");
  assert.deepEqual(safeOps(["open", "close", "stop"], true), ["close", "stop"]);
  assert.deepEqual(safeOps(["on", "off", "toggle"], true), ["off"]);
  assert.deepEqual(safeOps(["activate"], true), []);
  assert.deepEqual(safeOps(["open", "close"], false), ["open", "close"]);
});

test("the timeline under the live wall: common gaps, previews and which cameras play in full", async () => {
  const { commonGaps, previewAt, fullSet, gapAt } = await import("../../custom_components/infinitix/frontend/js/nvrlogic.js");
  assert.deepEqual(commonGaps([[[0, 10], [20, 40]], [[5, 30]]]), [[5, 10], [20, 30]]);
  assert.deepEqual(commonGaps([[[0, 10]], []]), []);
  assert.deepEqual(commonGaps([]), []);
  assert.ok(gapAt([[5, 10]], 5) && !gapAt([[5, 10]], 10));
  const c = { previews: [[0, 3600], [3601, 7200]], frames: [7205, 7210, 7300] };
  assert.deepEqual(previewAt(c, 100), { clip: 0, at: 100 });
  assert.deepEqual(previewAt(c, 7250), { frame: 1 });
  assert.deepEqual(previewAt(c, 7202), { clip: 1, at: 3599 });   // between the video and the first picture
  assert.equal(previewAt({ previews: [[0, 3600]], frames: [] }, 9000), null);   // never an old picture as if it were from then
  assert.deepEqual(fullSet(["a", "b", "c", "d", "e"], [], 4), ["a", "b", "c", "d"]);
  assert.deepEqual(fullSet(["a", "c", "d", "e"], ["b", "d", "e"], 2), ["d", "e"]);   // what plays goes on
});

test("the timeline from a day down to seconds", async () => {
  const L = await import("../../custom_components/infinitix/frontend/js/nvrlogic.js");
  const day = { start: 1000, end: 87400 };
  assert.deepEqual(L.tapeWindow(5000, 86400, day), { from: 1000, to: 87400 });
  assert.deepEqual(L.tapeWindow(5000, 60, day), { from: 4970, to: 5030 });
  assert.deepEqual(L.tapeWindow(1000, 3600, day), { from: -800, to: 2800 });   // the mark stays in the middle at midnight too
  assert.ok(Math.abs(L.tapeWindow(5000, 100, day, 0.96).from - 4904) < 1e-6);
  assert.deepEqual([86400, 21600, 3600, 600, 60, 30].map((x) => L.tickStep(x)), [21600, 7200, 900, 120, 15, 5]);
  assert.deepEqual(L.ticks(1000, 87400, 21600, 1000).map((t) => t - 1000), [0, 21600, 43200, 64800, 86400]);
  assert.deepEqual(L.ticks(1007, 1041, 15, 1000), [1015, 1030]);
  assert.deepEqual([5, 61.4, 50000, 70000, 1e9].map(L.clampZoom), [30, 61, 50000, 86400, 86400]);
});

test("the camera card of the home screen: one to four cameras, and a choice that always shows something", async () => {
  const { changeCams, alertText } = await import("../../custom_components/infinitix/frontend/js/nvrmini.js");
  const cams = ["a", "b", "c", "d", "e"].map((id) => ({ id })), p = { on: true, ids: [], shape: "grid", size: "m", pos: 0 };
  assert.deepEqual(changeCams(cams, p, "id", "b").ids, ["a", "c", "d"]);   // nothing was chosen yet: the first four were shown
  assert.equal(changeCams(cams, { ...p, ids: ["a", "b", "c", "d"] }, "id", "e"), null);
  assert.equal(changeCams(cams, { ...p, ids: ["a"] }, "id", "a"), null);
  assert.deepEqual(changeCams(cams, { ...p, ids: ["gone", "a"] }, "id", "e").ids, ["a", "e"]);
  assert.equal(changeCams(cams, { ...p, shape: "one", ids: ["a", "b"] }, "id", "e").ids[0], "e");
  assert.equal(changeCams(cams, p, "on", "", false).on, false);
  assert.equal(changeCams(cams, p, "pos", "2").pos, 2);
  const t = (k) => k;
  assert.equal(alertText(t, { kind: "unknown", label: "person", camera: "x" }, "Gate"), "nm_unknown, Gate");
  assert.equal(alertText(t, { kind: "known", name: "Shalom", label: "person", camera: "x" }, "Gate"), "Shalom, Gate");
  assert.equal(alertText(t, { kind: "off", camera: "", label: "server" }, ""), "nv_down"); assert.equal(alertText(t, { kind: "disk", camera: "", label: "lost" }, ""), "nm_lost"); assert.equal(alertText(t, { kind: "norec", camera: "x", label: "norec" }, "Gate"), "nm_norec, Gate");
});

test("a system page the way one person arranged it", async () => {
  const { arrange, moved, merged, ownPref } = await import("../../custom_components/infinitix/frontend/js/systems_logic.js");
  const items = ["a", "b", "c", "d"].map((eid) => ({ eid, pref: { size: "m", name: null } })), p = { order: ["c", "a"], hidden: ["b"], size: { a: "l" }, names: { c: "Mine" } };
  assert.deepEqual(arrange(items, p).map((e) => e.eid), ["c", "a", "d"]);   // a new device comes last, and is not lost
  const all = arrange(items, p, true); assert.deepEqual(all.map((e) => [e.eid, e.hid]), [["c", false], ["a", false], ["b", true], ["d", false]]);
  assert.equal(all[0].pref.name, "Mine"); assert.equal(all[1].pref.size, "l"); assert.equal(items[0].pref.size, "m");
  assert.deepEqual(moved(["a", "b", "c"], "c", "a"), ["c", "a", "b"]); assert.deepEqual(moved(["a", "b", "c"], "a", "b"), ["b", "a", "c"]); assert.deepEqual(moved(["a"], "x", "a"), ["a"]);
  assert.deepEqual(merged(["a", "x", "b"], ["b", "a", "c"]), ["b", "x", "a", "c"]);   // x is in a space that is not shown
  const q = { size: "m" }; assert.equal(ownPref(q, undefined, "a"), q);
});

test("the disk calculator", async () => {
  const { needs, plan, daysFor } = await import("../../custom_components/infinitix/frontend/js/nvrlogic.js");
  const cam = { id: "a", used: 1000, hour: 1000, motion: 0.25, object: 0.1, days: { always: 1, motion: 0, object: 0 } };
  assert.deepEqual(needs(cam, { always: 2, motion: 0, object: 0 }), { mb: 48000, sure: true });
  assert.equal(needs(cam, { always: 2, motion: 6, object: 16 }).mb, 24000 * (2 + 1 + 1));   // movement only after the second day, objects only after the sixth
  assert.equal(needs(cam, { always: 7, motion: 3, object: 2 }).mb, 168000);   // what is kept all the time covers the rest
  assert.equal(needs({ ...cam, motion: null }, { always: 1, motion: 3, object: 0 }).sure, false); assert.equal(needs({ ...cam, motion: null }, { always: 3, motion: 3, object: 0 }).sure, true);
  const info = { disk: { free: 50000, total: 99999 }, keep: 3000, cameras: [cam, { ...cam, id: "b" }] };
  const now = plan(info); assert.equal(now.room, 49000); assert.equal(now.need, 48000); assert.equal(now.fits, true); assert.ok(Math.abs(now.all - 49 / 48) < 1e-9);
  assert.equal(plan(info, "b", { always: 2, motion: 0, object: 0 }).fits, false);
  assert.equal(plan({ ...info, disk: null }).fits, null);
  assert.equal(Math.floor(daysFor(4, 8, 4)), 10);
});

test("a face that is good to learn from is told apart from a dark, small or blurred one", () => {
  const make = (w, h, f) => { const px = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set([...f(x, y), 255], (y * w + x) * 4); return px; };
  const sharp = (x, y) => ((x >> 2) + (y >> 2)) % 2 ? [200, 150, 120] : [90, 50, 40], soft = (x) => [120 + x / 2, 90 + x / 2, 60 + x / 2];
  assert.equal(L.quality(make(80, 90, sharp), 80, 90), "ok");
  assert.equal(L.quality(make(80, 90, soft), 80, 90), "blur");
  assert.equal(L.quality(make(80, 90, (x, y) => Array(3).fill(sharp(x, y)[0])), 80, 90), "night");
  assert.equal(L.quality(make(30, 40, sharp), 30, 40), "small");
});
test("whom somebody hears about", () => {
  const all = ["a", "b"];
  assert.deepEqual(L.peopleChoice({ kinds: ["known"], people: null }, all), all);
  assert.deepEqual(L.peopleChoice({ kinds: ["known"], people: ["b", "gone"] }, all), ["b"]);
  assert.deepEqual(L.peopleChoice({ kinds: ["car"], people: null }, all), []);
  assert.deepEqual([0, 1, 7, 8, 20].map(L.strength), [0, 1, 1, 2, 3]);
});

test("a camera scenario in words, and what is missing in it", async () => {
  const { camText, camWrong, freshCam, camBack } = await import("../../custom_components/infinitix/frontend/js/scncam.js");
  const app = { t, lang: "he" }, s = { cam: { cameras: [{ id: "gate", name: "שער" }] } };
  assert.equal(camText(app, s, freshCam({ what: "known", people: ["נועה"], cameras: ["gate"], when: "dark" })), "כשמזוהה: נועה (שער), רק כשחשוך");
  assert.equal(camText(app, s, freshCam({ when: "hours" })), "כשיש אדם לא מוכר, בין 22:00 ל־06:00");
  assert.equal(camWrong(t, freshCam()), "");
  for (const bad of [{ what: "known", people: [] }, { cameras: [] }, { when: "hours", to: "22:00" }]) assert.notEqual(camWrong(t, freshCam(bad)), "");
  assert.equal(camBack(t, freshCam()), ""); assert.match(camBack(t, freshCam({ back: 5 })), /5/);
});

test("the plus and minus of the timeline reach seconds and the whole day, and say what is seen", () => {
  let z = L.DAYS; const way = []; while (z > 30) { z = L.stepZoom(z, 1); way.push(z); } assert.deepEqual(way, [21600, 3600, 600, 60, 30]);
  assert.equal(L.stepZoom(30, 1), 30); assert.equal(L.stepZoom(2000, -1), 3600); assert.equal(L.stepZoom(2000, 1), 600); assert.equal(L.stepZoom(21600, -1), L.DAYS);
  assert.deepEqual([L.DAYS, 21600, 3600, 600, 60, 30].map((x) => L.widthText(t, x)), ["יום", "6 שעות", "שעה", "10 דקות", "דקה", "30 שניות"]);
});
test("hours that do not fit beside each other are not written", () => {
  assert.equal(L.tickStep(60), 15); assert.equal(L.tickStep(60, 3), 30); assert.equal(L.tickStep(30, 3), 10); assert.equal(L.tickStep(600, 3), 300);
});
test("the large view fills the screen, and cuts only a little off", () => {
  const f = (n, w, h) => L.fillCells(n, w, h, 3);
  assert.deepEqual([f(1, 844, 390).width, f(1, 844, 390).height], [844, 390]);
  assert.deepEqual([f(4, 844, 390).cols, f(8, 844, 390).cols, f(4, 1600, 900).cols, f(4, 390, 844).cols], [2, 4, 2, 1]);
  for (const [n, w, h] of [[1, 844, 390], [3, 844, 390], [4, 844, 390], [8, 844, 390], [16, 1900, 900], [4, 390, 844]]) { const { cols, width, height } = f(n, w, h), rows = Math.ceil(n / cols), a = width / height; assert.ok(cols * width + 3 * (cols - 1) <= w && rows * height + 3 * (rows - 1) <= h && a > 1.45 && a < 2.3, `${n} ${a}`); }
});

test("areas in the picture, and the choice for one camera", () => {
  const box = [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8]];
  assert.equal(L.inArea(box, [0.5, 0.5]), true); assert.equal(L.inArea(box, [0.5, 0.9]), false); assert.equal(L.inArea([[0, 0], [1, 0], [0, 1]], [0.9, 0.9]), false);
  assert.equal(L.crossed(box), false); assert.equal(L.crossed([box[0], box[2], box[1], box[3]]), true); assert.equal(L.crossed(box.slice(0, 3)), false);
  const n = { kinds: ["unknown"], cameras: ["a", "b"], each: {} };
  assert.deepEqual(["a", "c"].map((c) => L.camMode(n, c)), ["all", "no"]);
  const m = L.camChoice(n, ["a", "b", "c"], "a", { kinds: ["car"], zones: ["p"] });
  assert.equal(m.cameras, null); assert.deepEqual(m.each, { c: { kinds: [], zones: [] }, a: { kinds: ["car"], zones: ["p"] } });
  assert.deepEqual(["a", "b", "c"].map((c) => L.camMode(m, c)), ["own", "all", "no"]);
  assert.equal(L.camMode(L.camChoice(m, ["a"], "a", { kinds: null }), "a"), "all");
});

test("the screen of one camera: the last recording before a time, and where the mark stands", async () => {
  const gaps = [[100, 200], [300, 400], [398, 500]];
  assert.equal(L.recordedBefore(gaps, 450, 0), 299); assert.equal(L.recordedBefore(gaps, 250, 0), 250); assert.equal(L.recordedBefore([[0, 500]], 450, 0), null);
  const { frac, clip } = await import("../../custom_components/infinitix/frontend/js/nvrone.js"), now = Date.now() / 1000;
  assert.equal(frac({ live: true, zoom: 3600 }).frac, 0.94); assert.equal(frac({ at: now - 86000, zoom: 3600 }).frac, 0.5);
  const near = frac({ at: now - 360, zoom: 3600 }).frac; assert.ok(near > 0.83 && near < 0.85); assert.equal(frac({ drag: true, frac: 0.7, zoom: 60, at: 0 }).frac, 0.7);   // under a finger it does not move
  const day = { start: now - 5000, end: now + 5000 }, c = clip({ live: true, len: 60, day }); assert.ok(Math.round(c.end - c.start) === 60 && c.end < now - 30);
  assert.deepEqual(clip({ at: now - 1000, len: 60, day }), { start: now - 1000, end: now - 940 });
});
