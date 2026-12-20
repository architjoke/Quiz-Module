import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONTENT_STATUS } from "../config/constants.js";
import { ApiError } from "../lib/ApiError.js";
import { assertContentStatusTransition } from "./content-status.js";

describe("content-status", () => {
  it("allows draft to published", () => {
    assert.doesNotThrow(() =>
      assertContentStatusTransition(
        CONTENT_STATUS.DRAFT,
        CONTENT_STATUS.PUBLISHED
      )
    );
  });

  it("rejects published to in-review", () => {
    assert.throws(
      () =>
        assertContentStatusTransition(
          CONTENT_STATUS.PUBLISHED,
          CONTENT_STATUS.IN_REVIEW
        ),
      (error: unknown) =>
        error instanceof ApiError && error.code === "INVALID_STATUS_TRANSITION"
    );
  });
});
