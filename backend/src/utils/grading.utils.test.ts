import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Prisma } from "@prisma/client";
import { gradeAnswer } from "./grading.utils.js";

describe("gradeAnswer", () => {
  it("scores MCQ by option id", () => {
    const key = {
      correctOptionId: "opt-a",
      correctNumeric: null,
      numericTolerance: null,
    };
    assert.equal(gradeAnswer(key, { selectedOptionId: "opt-a" }), true);
    assert.equal(gradeAnswer(key, { selectedOptionId: "opt-b" }), false);
    assert.equal(gradeAnswer(key, { selectedOptionId: null }), null);
  });

  it("scores numeric answers within tolerance", () => {
    const key = {
      correctOptionId: null,
      correctNumeric: "10",
      numericTolerance: "0.5",
    };
    assert.equal(gradeAnswer(key, { numericAnswer: 10 }), true);
    assert.equal(gradeAnswer(key, { numericAnswer: "10.4" }), true);
    assert.equal(
      gradeAnswer(key, { numericAnswer: new Prisma.Decimal(11) }),
      false
    );
    assert.equal(gradeAnswer(key, { numericAnswer: null }), null);
  });

  it("returns null when the key cannot be graded", () => {
    assert.equal(
      gradeAnswer(
        { correctOptionId: null, correctNumeric: null, numericTolerance: null },
        { selectedOptionId: "x" }
      ),
      null
    );
  });
});
