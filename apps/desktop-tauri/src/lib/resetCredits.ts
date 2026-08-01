import type { RateLimitResetCreditSnapshot } from "../types/bridge";

export const CHINA_TIME_ZONE = "Asia/Shanghai";
export const RESET_CREDIT_CRITICAL_MS = 24 * 60 * 60 * 1_000;
export const RESET_CREDIT_WARNING_MS = 3 * RESET_CREDIT_CRITICAL_MS;

export type ResetCreditUrgency =
  | "normal"
  | "warning"
  | "critical"
  | "expired"
  | "unknown";

export interface ResetCreditRemainingTime {
  urgency: ResetCreditUrgency;
  days: number;
  hours: number;
  minutes: number;
  remainingMs: number | null;
}

/**
 * Format an RFC 3339 timestamp in mainland-China civil time. Rebuilding the
 * output from parts avoids locale-dependent field order and makes the fixed
 * Asia/Shanghai conversion explicit and testable.
 */
export function formatChinaDateTime(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: CHINA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value;
  const year = part("year");
  const month = part("month");
  const day = part("day");
  const hour = part("hour");
  const minute = part("minute");
  if (!year || !month || !day || !hour || !minute) return null;
  return `${year}-${month}-${day} ${hour}:${minute}`;
}

export function getResetCreditRemainingTime(
  expiresAt: string | null,
  nowMs = Date.now(),
): ResetCreditRemainingTime {
  const expiryMs = expiresAt ? Date.parse(expiresAt) : Number.NaN;
  if (!Number.isFinite(expiryMs)) {
    return {
      urgency: "unknown",
      days: 0,
      hours: 0,
      minutes: 0,
      remainingMs: null,
    };
  }

  const remainingMs = expiryMs - nowMs;
  const urgency: ResetCreditUrgency =
    remainingMs <= 0
      ? "expired"
      : remainingMs < RESET_CREDIT_CRITICAL_MS
        ? "critical"
        : remainingMs < RESET_CREDIT_WARNING_MS
          ? "warning"
          : "normal";
  const totalMinutes = Math.max(0, Math.ceil(remainingMs / 60_000));
  return {
    urgency,
    days: Math.floor(totalMinutes / (24 * 60)),
    hours: Math.floor((totalMinutes % (24 * 60)) / 60),
    minutes: totalMinutes % 60,
    remainingMs,
  };
}

/**
 * Return the next instant at which a visible countdown, urgency badge, or
 * availability row can change. This keeps the UI accurate at the 3-day,
 * 24-hour, minute, and expiry boundaries without polling every second.
 */
export function getNextResetCreditUpdateDelay(
  credits: readonly RateLimitResetCreditSnapshot[],
  nowMs = Date.now(),
): number | null {
  let nextDelay = Number.POSITIVE_INFINITY;

  for (const credit of credits) {
    const expiryMs = credit.expiresAt ? Date.parse(credit.expiresAt) : Number.NaN;
    if (!Number.isFinite(expiryMs)) continue;
    const remainingMs = expiryMs - nowMs;
    if (remainingMs <= 0) continue;

    const minuteRemainder = remainingMs % 60_000;
    let creditDelay = Math.min(
      minuteRemainder === 0 ? 60_000 : minuteRemainder,
      remainingMs,
    );

    for (const threshold of [
      RESET_CREDIT_WARNING_MS,
      RESET_CREDIT_CRITICAL_MS,
    ]) {
      if (remainingMs >= threshold) {
        const thresholdDelay = remainingMs - threshold + 1;
        creditDelay =
          thresholdDelay <= creditDelay + 1
            ? thresholdDelay
            : Math.min(creditDelay, thresholdDelay);
      }
    }
    nextDelay = Math.min(nextDelay, creditDelay);
  }

  return Number.isFinite(nextDelay) ? Math.max(50, nextDelay) : null;
}

/** Sort soonest expiry first; invalid or missing expiry timestamps come last. */
export function sortResetCreditsByExpiry(
  credits: readonly RateLimitResetCreditSnapshot[],
): RateLimitResetCreditSnapshot[] {
  return credits
    .map((credit, index) => ({ credit, index }))
    .sort((left, right) => {
      const leftMs = left.credit.expiresAt
        ? Date.parse(left.credit.expiresAt)
        : Number.NaN;
      const rightMs = right.credit.expiresAt
        ? Date.parse(right.credit.expiresAt)
        : Number.NaN;
      const leftValid = Number.isFinite(leftMs);
      const rightValid = Number.isFinite(rightMs);
      if (leftValid && rightValid && leftMs !== rightMs) return leftMs - rightMs;
      if (leftValid !== rightValid) return leftValid ? -1 : 1;
      return left.index - right.index;
    })
    .map(({ credit }) => credit);
}
