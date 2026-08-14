import assert from "node:assert/strict";
import test from "node:test";
import { hashPassword, verifyPasswordOrDummy } from "../app/student-auth.ts";
import { normalizeEgyptianPhone, parseStudentProfile } from "../app/student-profile.ts";

test("student profiles are normalized and validated consistently", () => {
  const profile = parseStudentProfile({
    fullName: "  محمود   المنصور ",
    phone: "+20 109 960 2388",
    studyYear: "4",
    faculty: " كلية الهندسة ",
    university: " جامعة القاهرة ",
  });
  assert.deepEqual(profile, {
    fullName: "محمود المنصور",
    phone: "01099602388",
    studyYear: 4,
    faculty: "كلية الهندسة",
    university: "جامعة القاهرة",
  });
  assert.equal(normalizeEgyptianPhone("+20 (109) 960-2388"), "01099602388");
  assert.deepEqual(parseStudentProfile({ fullName: "اسم", phone: "123", studyYear: 0 }), { error: "اكتب الاسم بالكامل بحد أقصى 160 حرفًا" });
});

test("unknown accounts still execute password verification without authenticating", async () => {
  const credentials = await hashPassword("a-secure-student-password");
  assert.deepEqual(await verifyPasswordOrDummy("a-secure-student-password", { passwordHash: credentials.hash, passwordSalt: credentials.salt }), { valid: true, needsRehash: false });
  assert.deepEqual(await verifyPasswordOrDummy("anything", null), { valid: false, needsRehash: false });
});
