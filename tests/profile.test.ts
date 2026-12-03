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

test("students can register with a name and add optional profile details later", () => {
  assert.deepEqual(parseStudentProfile({ fullName: "طالب المنصور" }), {
    fullName: "طالب المنصور",
    phone: null,
    studyYear: null,
    faculty: null,
    university: null,
  });
  assert.deepEqual(parseStudentProfile({ fullName: "طالب المنصور", studyYear: "8" }), { error: "اختر السنة الجامعية" });
  assert.deepEqual(parseStudentProfile({ fullName: "طالب المنصور", phone: "123" }), { error: "رقم الموبايل يجب أن يكون رقمًا مصريًا صحيحًا" });
});

test("unknown accounts still execute password verification without authenticating", async () => {
  const credentials = await hashPassword("a-secure-student-password");
  assert.deepEqual(await verifyPasswordOrDummy("a-secure-student-password", { passwordHash: credentials.hash, passwordSalt: credentials.salt }), { valid: true, needsRehash: false });
  assert.deepEqual(await verifyPasswordOrDummy("anything", null), { valid: false, needsRehash: false });
});
