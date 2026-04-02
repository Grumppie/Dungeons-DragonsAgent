import test from "node:test";
import assert from "node:assert/strict";

import { computeFOV } from "../../shared/fov.js";

test("computeFOV keeps origin visible and stops sight behind an opaque wall", () => {
  const opaque = new Set(["2:1"]);
  const visible = computeFOV(1, 1, 5, (x, y) => opaque.has(`${x}:${y}`));

  assert.equal(visible.has("1:1"), true);
  assert.equal(visible.has("2:1"), true);
  assert.equal(visible.has("3:1"), false);
  assert.equal(visible.has("1:3"), true);
});

test("computeFOV reveals open diagonals inside the radius", () => {
  const visible = computeFOV(4, 4, 3, () => false);

  assert.equal(visible.has("4:4"), true);
  assert.equal(visible.has("6:6"), true);
  assert.equal(visible.has("7:7"), false);
});
