import { useEffect, useMemo, useState } from "react";
import { useLocale } from "../hooks/useLocale";
import {
  formatChinaDateTime,
  getNextResetCreditUpdateDelay,
  getResetCreditRemainingTime,
  sortResetCreditsByExpiry,
} from "../lib/resetCredits";
import type { RateLimitResetCreditsSnapshot } from "../types/bridge";

function replacePlaceholders(template: string, values: Array<string | number>): string {
  let result = template;
  for (const value of values) result = result.replace("{}", String(value));
  return result;
}

export default function ResetCreditDetails({
  details,
}: {
  details: RateLimitResetCreditsSnapshot;
}) {
  const { t } = useLocale();
  const [nowMs, setNowMs] = useState(Date.now);
  const credits = useMemo(
    () => sortResetCreditsByExpiry(details.credits),
    [details.credits],
  );

  useEffect(() => {
    setNowMs(Date.now());
  }, [details]);

  useEffect(() => {
    const delay = getNextResetCreditUpdateDelay(credits, nowMs);
    if (delay == null) return;
    const timer = window.setTimeout(() => setNowMs(Date.now()), delay);
    return () => window.clearTimeout(timer);
  }, [credits, nowMs]);

  const activeCredits = credits.filter(
    (credit) =>
      getResetCreditRemainingTime(credit.expiresAt, nowMs).urgency !== "expired",
  );
  const expiredCreditCount = credits.length - activeCredits.length;
  const availableCount = Math.max(
    0,
    details.availableCount - expiredCreditCount,
  );

  return (
    <section className="reset-credits" aria-label={t("ResetCreditsTitle")}>
      <div className="reset-credits__header">
        <span className="menu-metric__title">{t("ResetCreditsTitle")}</span>
        <span className="reset-credits__count">
          {replacePlaceholders(t("ResetCreditsAvailableCount"), [
            availableCount,
          ])}
        </span>
      </div>

      {activeCredits.length > 0 && (
        <ol className="reset-credits__list">
          {activeCredits.map((credit, index) => {
            const remaining = getResetCreditRemainingTime(
              credit.expiresAt,
              nowMs,
            );
            const grantedAt = formatChinaDateTime(credit.grantedAt);
            const expiresAt = formatChinaDateTime(credit.expiresAt);
            const badge =
              remaining.urgency === "critical"
                ? t("ResetCreditExpiringSoon")
                : remaining.urgency === "warning"
                  ? t("ResetCreditAttention")
                  : null;
            const remainingText =
              remaining.remainingMs == null
                ? t("ResetCreditUnknownTime")
                : replacePlaceholders(t("ResetCreditRemaining"), [
                    remaining.days,
                    remaining.hours,
                    remaining.minutes,
                  ]);
            const chinaTime = t("ResetCreditChinaTime");

            return (
              <li
                className="reset-credit"
                data-urgency={remaining.urgency}
                key={`${credit.expiresAt ?? "unknown"}-${credit.grantedAt ?? "unknown"}-${index}`}
              >
                <div className="reset-credit__title-row">
                  <strong>
                    {replacePlaceholders(t("ResetCreditLabel"), [index + 1])}
                  </strong>
                  {badge && <span className="reset-credit__badge">{badge}</span>}
                </div>
                <dl className="reset-credit__times">
                  <div>
                    <dt>{t("ResetCreditGrantedAt")}</dt>
                    <dd>
                      {grantedAt
                        ? `${grantedAt} (${chinaTime})`
                        : t("ResetCreditUnknownTime")}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("ResetCreditExpiresAt")}</dt>
                    <dd>
                      {expiresAt
                        ? `${expiresAt} (${chinaTime})`
                        : t("ResetCreditUnknownTime")}
                    </dd>
                  </div>
                  <div className="reset-credit__remaining">
                    <dt>{t("ResetCreditRemainingLabel")}</dt>
                    <dd>{remainingText}</dd>
                  </div>
                </dl>
              </li>
            );
          })}
        </ol>
      )}

      {availableCount === 0 && activeCredits.length === 0 && (
        <p className="reset-credits__empty" role="status">
          {t("ResetCreditsEmpty")}
        </p>
      )}

      {availableCount !== activeCredits.length && (
        <p className="reset-credits__partial" role="status">
          {replacePlaceholders(t("ResetCreditDetailsIncomplete"), [
            availableCount,
            activeCredits.length,
          ])}
        </p>
      )}
    </section>
  );
}
