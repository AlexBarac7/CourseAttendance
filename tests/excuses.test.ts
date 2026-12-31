import { expect, test } from "vitest";
import { validDocument, requestStatus, validRejection } from "../app/excuses/model";

test("document metadata enforces formats and exact size boundaries", () => {
  for (const type of ["application/pdf", "image/jpeg", "image/png", "image/heic"]) {
    expect(validDocument({ name: "synthetic", type, size: 10485760 })).toBe(true);
    expect(validDocument({ name: "synthetic", type, size: 1 })).toBe(true);
  }
  for (const size of [0, -1, 1.5, 10485761, "100"])
    expect(validDocument({ name: "synthetic", type: "application/pdf", size })).toBe(false);
  expect(validDocument({ name: "synthetic", type: "text/html", size: 10 })).toBe(false);
  expect(validDocument({ name: "", type: "application/pdf", size: 10 })).toBe(false);
});

test("five request states preserve partial approval during resubmission and cancellation", () => {
  expect(requestStatus(["pending"])).toBe("pending");
  expect(requestStatus(["approved", "approved"])).toBe("approved");
  expect(requestStatus(["rejected"])).toBe("rejected");
  expect(requestStatus(["cancelled"])).toBe("cancelled");
  for (const rest of ["rejected", "pending", "cancelled"] as const)
    expect(requestStatus(["approved", rest])).toBe("partial");
  expect(requestStatus(["pending", "rejected"])).toBe("pending");
});

test("rejections require an approved reason and an explanation for other", () => {
  for (const reason of ["unreadable", "incomplete", "date_mismatch", "unsuitable"])
    expect(validRejection(reason, "")).toBe(true);
  expect(validRejection("other", " ")).toBe(false);
  expect(validRejection("other", "Synthetic explanation")).toBe(true);
  expect(validRejection("deadline", "Late")).toBe(false);
  expect(validRejection(null, "")).toBe(false);
});
