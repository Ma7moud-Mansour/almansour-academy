import test from "node:test";
import assert from "node:assert/strict";
import {
  defaultTiers,
  estimate,
  money,
  proportion,
  ruleSet,
  tierIndex,
} from "../app/campus/rules.ts";
import { filters, csvCell } from "../app/campus/reports.ts";
test("progressive commissions use the marginal sale and a discounted 600 EGP base", () => {
  const net = 60000 - proportion(60000, 1500, 10000);
  assert.equal(net, 51000);
  for (const [sale, expected] of [
    [1, 5100],
    [9, 5100],
    [10, 7650],
    [24, 7650],
    [25, 10200],
    [49, 10200],
    [50, 12750],
  ]) {
    assert.equal(
      proportion(net, defaultTiers[tierIndex(sale, defaultTiers)][1], 10000),
      expected,
    );
    assert.equal(
      estimate(60000, sale, 1500, defaultTiers) -
        estimate(60000, sale - 1, 1500, defaultTiers),
      expected,
    );
  }
});
test("minor units and proportional reversals round exactly", () => {
  assert.equal(money("76.50"), 7650);
  assert.equal(proportion(2147483647, 2147483646, 2147483647), 2147483646);
  assert.throws(() => money("3.001"));
  assert.throws(() => money("-1"));
  assert.throws(() => money("NaN"));
  assert.throws(() =>
    ruleSet([
      [1, 10],
      [9, 20],
      [9, 30],
      [12, 40],
    ]),
  );
});
test("reject invalid filters and neutralize CSV formulas", () => {
  assert.throws(() => filters(new URLSearchParams("from=2025-02-30")));
  assert.throws(() => filters(new URLSearchParams("page=-1")));
  assert.equal(csvCell("=1+1"), '"\'=1+1"');
});
