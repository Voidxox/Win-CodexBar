import { describe, expect, it } from "vitest";
import {
  formatChinaDateTime,
  getNextResetCreditUpdateDelay,
  getResetCreditRemainingTime,
  sortResetCreditsByExpiry,
} from "./resetCredits";

describe("reset credit time helpers", () => {
  it("always formats timestamps in Asia/Shanghai", () => {
    expect(formatChinaDateTime("2026-08-01T12:34:00Z")).toBe(
      "2026-08-01 20:34",
    );
    expect(formatChinaDateTime("invalid")).toBeNull();
  });

  it("includes days, hours, and minutes using a ceiling minute", () => {
    const now = Date.parse("2026-08-01T00:00:00Z");
    const remaining = getResetCreditRemainingTime(
      "2026-08-03T03:04:01Z",
      now,
    );

    expect(remaining).toMatchObject({
      urgency: "warning",
      days: 2,
      hours: 3,
      minutes: 5,
    });
  });

  it("applies strict 24-hour and 3-day warning boundaries", () => {
    const now = Date.parse("2026-08-01T00:00:00Z");
    const after = (milliseconds: number) =>
      new Date(now + milliseconds).toISOString();

    expect(getResetCreditRemainingTime(after(24 * 60 * 60 * 1_000 - 1), now).urgency)
      .toBe("critical");
    expect(getResetCreditRemainingTime(after(24 * 60 * 60 * 1_000), now).urgency)
      .toBe("warning");
    expect(getResetCreditRemainingTime(after(3 * 24 * 60 * 60 * 1_000 - 1), now).urgency)
      .toBe("warning");
    expect(getResetCreditRemainingTime(after(3 * 24 * 60 * 60 * 1_000), now).urgency)
      .toBe("normal");
  });

  it("sorts earliest expiry first and keeps missing timestamps last", () => {
    const sorted = sortResetCreditsByExpiry([
      { grantedAt: null, expiresAt: null },
      { grantedAt: null, expiresAt: "2026-08-05T00:00:00Z" },
      { grantedAt: null, expiresAt: "2026-08-02T00:00:00Z" },
    ]);

    expect(sorted.map((credit) => credit.expiresAt)).toEqual([
      "2026-08-02T00:00:00Z",
      "2026-08-05T00:00:00Z",
      null,
    ]);
  });

  it("schedules updates at urgency, minute, and expiry boundaries", () => {
    const now = Date.parse("2026-08-01T00:00:00Z");

    expect(
      getNextResetCreditUpdateDelay(
        [
          {
            grantedAt: null,
            expiresAt: new Date(now + 24 * 60 * 60 * 1_000 + 250).toISOString(),
          },
        ],
        now,
      ),
    ).toBe(251);
    expect(
      getNextResetCreditUpdateDelay(
        [
          {
            grantedAt: null,
            expiresAt: new Date(now + 61_250).toISOString(),
          },
        ],
        now,
      ),
    ).toBe(1_250);
    expect(
      getNextResetCreditUpdateDelay(
        [{ grantedAt: null, expiresAt: new Date(now + 40).toISOString() }],
        now,
      ),
    ).toBe(50);
    expect(
      getNextResetCreditUpdateDelay(
        [{ grantedAt: null, expiresAt: null }],
        now,
      ),
    ).toBeNull();
  });
});
