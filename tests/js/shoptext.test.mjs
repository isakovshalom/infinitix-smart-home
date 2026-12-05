// Hebrew shopping-text parser tests.  Run:  node --test tests/js/
import test from "node:test";
import assert from "node:assert/strict";
import { parseShoppingText, buildDictionary, summaryOf, validateProposed, normalize } from "../../custom_components/infinitix/frontend/js/shoptext.js";

const P = (text, dict) => parseShoppingText(text, dict).items;
const brief = (items) => items.map((i) => [i.name, i.quantity, i.unit]);

test("two products, no comma", () => {
  assert.deepEqual(brief(P("עגבניות מלפפונים")), [["עגבניות", 1, "unit"], ["מלפפונים", 1, "unit"]]);
});
test("five products in one breath, nothing separates them", () => {
  assert.deepEqual(brief(P("עגבניות מלפפונים חלב ביצים לחם")), [["עגבניות", 1, "unit"], ["מלפפונים", 1, "unit"], ["חלב", 1, "unit"], ["ביצים", 1, "unit"], ["לחם", 1, "unit"]]);
});
test("command words are removed", () => {
  assert.deepEqual(brief(P("תוסיף עגבניות מלפפונים לרשימה")), [["עגבניות", 1, "unit"], ["מלפפונים", 1, "unit"]]);
  assert.deepEqual(brief(P("אני צריך לקנות חלב וגם לחם")), [["חלב", 1, "unit"], ["לחם", 1, "unit"]]);
});
test("the long natural sentence from the brief", () => {
  const r = P("תוסיף עגבניות מלפפונים שני בקבוקי חלב תבנית ביצים וקילו תפוחים");
  assert.deepEqual(brief(r), [["עגבניות", 1, "unit"], ["מלפפונים", 1, "unit"], ["חלב", 2, "bottle"], ["ביצים", 1, "tray"], ["תפוחים", 1, "kg"]]);
});
test("longest match keeps multi-word products whole", () => {
  assert.deepEqual(brief(P("גבינה צהובה נייר טואלט חלב")), [["גבינה צהובה", 1, "unit"], ["נייר טואלט", 1, "unit"], ["חלב", 1, "unit"]]);
  assert.deepEqual(brief(P("חלב ללא לקטוז לחם מלא ביצים")), [["חלב ללא לקטוז", 1, "unit"], ["לחם מלא", 1, "unit"], ["ביצים", 1, "unit"]]);
  assert.deepEqual(brief(P("אבקת כביסה שמן זית")), [["אבקת כביסה", 1, "unit"], ["שמן זית", 1, "unit"]]);
});
test("quantities with a glued conjunction", () => {
  assert.deepEqual(brief(P("שני בקבוקי חלב וקילו עגבניות")), [["חלב", 2, "bottle"], ["עגבניות", 1, "kg"]]);
});
test("cola zero is one product, bottles and a six-pack are units", () => {
  assert.deepEqual(brief(P("קולה זירו שלושה בקבוקים ומים שישייה")), [["קולה זירו", 3, "bottle"], ["מים", 1, "sixpack"]]);
});
test("digits, half, quarter, pair", () => {
  assert.deepEqual(brief(P("3 לחמניות חצי קילו גבינה צהובה זוג מלפפונים")), [["לחמניות", 3, "unit"], ["גבינה צהובה", 0.5, "kg"], ["מלפפונים", 2, "unit"]]);
  assert.deepEqual(brief(P('2 ק"ג תפוחים ו-500 גרם שום')), [["תפוחים", 2, "kg"], ["שום", 500, "g"]]);
});
test("abbreviated units and a number after the product", () => {
  assert.deepEqual(brief(P("שלוש קופסאות טונה")), [["טונה", 3, "can"]]);
  assert.equal(P("חלב 2")[0].quantity, 2);
});
test("punctuation and bullets are optional, not required", () => {
  assert.deepEqual(brief(P("• חלב\n• לחם, ביצים; עגבניות.")), [["חלב", 1, "unit"], ["לחם", 1, "unit"], ["ביצים", 1, "unit"], ["עגבניות", 1, "unit"]]);
  assert.equal(normalize("1. חלב"), "חלב");
});
test("known products have high confidence, unknown words need review", () => {
  const r = P("חלב זנגוויל");
  assert.equal(r[0].requiresReview, false);
  assert.ok(r[0].confidence >= 0.9);
  assert.equal(r[1].name, "זנגוויל");
  assert.equal(r[1].requiresReview, true);
  assert.ok(r[1].confidence < 0.8);
});
test("ambiguous two-word product becomes a question with both readings", () => {
  const r = P("חלב שקדים");
  assert.equal(r.length, 1);
  assert.ok(r[0].question);
  assert.deepEqual(r[0].question.options.map((o) => o.names), [["חלב שקדים"], ["חלב", "שקדים"]]);
  assert.equal(r[0].requiresReview, true);
});
test("a learned alias resolves the ambiguity for good", () => {
  const dict = buildDictionary({ aliases: [{ alias: "חלב שקדים", name: "חלב שקדים" }] });
  const r = P("חלב שקדים לחם", dict);
  assert.deepEqual(brief(r), [["חלב שקדים", 1, "unit"], ["לחם", 1, "unit"]]);
  assert.equal(r[0].requiresReview, false);
});
test("household products beat the dictionary and are matched whole", () => {
  const dict = buildDictionary({ products: ["שוקולד מריר 70%", "יוגורט פרו"] });
  assert.deepEqual(brief(P("שוקולד מריר 70% יוגורט פרו חלב", dict)), [["שוקולד מריר 70%", 1, "unit"], ["יוגורט פרו", 1, "unit"], ["חלב", 1, "unit"]]);
});
test("learned alias maps what was heard to the canonical name", () => {
  const dict = buildDictionary({ aliases: [{ alias: "קולה זירו", name: "קוקה קולה זירו" }] });
  const r = P("קולה זירו", dict);
  assert.equal(r[0].name, "קוקה קולה זירו");
  assert.equal(r[0].canonicalProductId, "קוקה קולה זירו");
});
test("repeated products are merged and flagged", () => {
  const r = P("חלב לחם חלב");
  assert.deepEqual(brief(r), [["חלב", 2, "unit"], ["לחם", 1, "unit"]]);
  assert.equal(r[0].requiresReview, true);
});
test("OCR-like lines with low-confidence garbage are not silently trusted", () => {
  const r = P("חלב xq7z לחם");
  assert.equal(r.find((x) => x.name === "xq7z").requiresReview, true);
  assert.equal(r.find((x) => x.name === "xq7z").confidence < 0.8, true);
});
test("printed list with numbering and checkboxes", () => {
  assert.deepEqual(brief(P("1. חלב\n2. ☐ לחם מלא\n3. ✓ ביצים", undefined)), [["חלב", 1, "unit"], ["לחם מלא", 1, "unit"], ["ביצים", 1, "unit"]]);
});
test("summary text and validation", () => {
  assert.equal(summaryOf({ name: "חלב", quantity: 2, unit: "bottle" }), "חלב (2 בקבוקים)");
  assert.equal(summaryOf({ name: "חלב", quantity: 1, unit: "unit" }), "חלב");
  assert.equal(summaryOf({ name: "גבינה", quantity: 0.5, unit: "kg" }), "גבינה (חצי ק״ג)");
  assert.equal(validateProposed({ name: " ", quantity: 1 }), null);
  assert.equal(validateProposed({ name: "חלב", quantity: -1 }), null);
  assert.equal(validateProposed({ name: "חלב", quantity: 2, unit: "weird" }).unit, "unit");
});

test("spoken add-to-shopping-list requests are recognised, device commands are not", async () => {
  const { shoppingVoiceIntent } = await import("../../custom_components/infinitix/frontend/js/shoptext.js");
  assert.ok(shoppingVoiceIntent("רוני תוסיף עגבניות מלפפונים לרשימת הקניות", ["רוני"]));
  assert.ok(!shoppingVoiceIntent("רוני תוסיף עגבניות מלפפונים לרשימת הקניות", ["רוני"]).startsWith("רוני"));
  assert.ok(shoppingVoiceIntent("add milk to the shopping list"));
  assert.equal(shoppingVoiceIntent("תדליק את האור במטבח"), null);
  assert.equal(shoppingVoiceIntent("מה יש ברשימת הקניות"), null);
});
