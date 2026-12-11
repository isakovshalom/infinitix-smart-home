import test from "node:test";
import assert from "node:assert/strict";
import { gridFor, iso, unproject } from "../../custom_components/infinitix/frontend/js/propmap.js";

test("drawing fits the box and projection round-trips", () => {
  for (const n of [1, 2, 5, 9, 14]) {
    const g = gridFor(n), I = iso(g);
    for (const [x, y] of [[0, 0], [g.W, 0], [g.W, g.D], [0, g.D]]) {
      const [sx, sy] = I.P(x, y);
      assert.ok(sx >= 0 && sx <= 1000 && sy >= 0 && sy <= 640, `corner inside box for n=${n}`);
    }
    for (const [px, py] of [[10, 20], [50, 50], [90, 5], [0, 100]]) {
      const [sx, sy] = I.P((px / 100) * g.W, (py / 100) * g.D);
      const u = unproject(g, I, sx, sy);
      assert.ok(Math.abs(u.x - px) < 0.01 && Math.abs(u.y - py) < 0.01);
    }
  }
});
