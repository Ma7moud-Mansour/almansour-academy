import test from "node:test";
import assert from "node:assert/strict";
import { deterministicShuffle, expiresAt } from "../app/assessment-utils.ts";
test("question shuffle is stable for the same attempt",()=>{
  const questions=[1,2,3,4,5];
  assert.deepEqual(deterministicShuffle(questions,42),deterministicShuffle(questions,42));
  assert.deepEqual([...deterministicShuffle(questions,42)].sort(),questions);
});
test("assessment expiry uses the server start time",()=>{
  const started=new Date("2026-07-26T10:00:00Z");
  assert.equal(expiresAt(started,30)?.toISOString(),"2026-07-26T10:30:00.000Z");
  assert.equal(expiresAt(started,null),null);
});
