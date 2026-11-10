import test from "node:test";
import assert from "node:assert/strict";
import { shouldUseNativeGlass } from "../src/lib/glassPolicy.ts";

test("glass remains opaque until accessibility preferences and both native capabilities are known", () => {
  assert.equal(shouldUseNativeGlass("ios", true, true, null), false);
  assert.equal(shouldUseNativeGlass("ios", true, true, true), false);
  assert.equal(shouldUseNativeGlass("ios", true, true, false), true);
  for (const platform of ["web", "android"])
    assert.equal(shouldUseNativeGlass(platform, true, true, false), false);
  for (const [api, design] of [
    [false, false],
    [false, true],
    [true, false],
  ])
    assert.equal(shouldUseNativeGlass("ios", api, design, false), false);
});
