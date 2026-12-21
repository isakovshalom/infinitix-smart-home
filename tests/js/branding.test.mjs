// The product shows its own name: no screen text names the platform underneath, except the legal credit on the About screen.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const dir = new URL("../../custom_components/infinitix/frontend/js/", import.meta.url);

test("user-visible strings do not say Home Assistant or HA (the About credit is the only exception)", () => {
  for (const f of fs.readdirSync(dir).filter((n) => /^i18n.*\.js$/.test(n))) {
    const text = fs.readFileSync(new URL(f, dir), "utf8").replace(/about_ha: "(?:[^"\\]|\\.)*"/g, "");
    const lines = text.split("\n").filter((l) => !l.trim().startsWith("//") && !l.trim().startsWith("*"));
    for (const l of lines) assert.ok(!/Home Assistant|(?<![A-Za-z])HA(?![A-Za-z])/.test(l), `${f}: ${l.trim().slice(0, 100)}`);
  }
});
