import test from "node:test";
import assert from "node:assert/strict";
import { hashPassword, secureTokenEquals, verifyPassword } from "../app/student-auth.ts";
import { hashVerificationCode } from "../app/verification-email.ts";

test("password hashes verify and legacy hashes request an upgrade", async () => {
  const current = await hashPassword("a-long-test-password");
  assert.deepEqual(await verifyPassword("a-long-test-password", current.salt, current.hash), { valid: true, needsRehash: false });
  assert.equal((await verifyPassword("wrong-password", current.salt, current.hash)).valid, false);
  const legacy = await hashPassword("a-long-test-password", current.salt, 210_000);
  assert.deepEqual(await verifyPassword("a-long-test-password", legacy.salt, legacy.hash), { valid: true, needsRehash: true });
});

test("verification codes are signed deterministically and compared safely", async () => {
  const first = await hashVerificationCode("student@example.com", "123456");
  const same = await hashVerificationCode("student@example.com", "123456");
  const different = await hashVerificationCode("student@example.com", "654321");
  assert.equal(secureTokenEquals(first, same), true);
  assert.equal(secureTokenEquals(first, different), false);
});
