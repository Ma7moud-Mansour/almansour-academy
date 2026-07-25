import test from "node:test";
import assert from "node:assert/strict";
import { calculatePrice, poundsToPiasters } from "../app/pricing.ts";
test("percentage and fixed discounts are calculated in piasters",()=>{
  assert.equal(calculatePrice({pricePiasters:10000,discountType:"percentage",discountValue:25}).finalPrice,7500);
  assert.equal(calculatePrice({pricePiasters:10000,discountType:"fixed",discountValue:1500}).finalPrice,8500);
  assert.equal(poundsToPiasters("125.50"),12550);
});
test("expired discounts are ignored",()=>{
  const result=calculatePrice({pricePiasters:10000,discountType:"percentage",discountValue:50,discountEndsAt:"2020-01-01"});
  assert.equal(result.finalPrice,10000);assert.equal(result.discountActive,false);
});
