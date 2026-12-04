import { CronExpressionParser } from "cron-parser";

export interface CronPreview {
  next: Date;
  human: string;
}

export function nextCronDate(
  expression: string,
  timezone: string,
  from: Date = new Date(),
): Date | null {
  try {
    const interval = CronExpressionParser.parse(expression, {
      currentDate: from,
      tz: timezone,
    });
    return interval.next().toDate();
  } catch {
    return null;
  }
}

export function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export function isValidCron(expression: string, timezone = "UTC"): boolean {
  if (!expression.trim()) return false;
  if (!isValidTimezone(timezone)) return false;
  return nextCronDate(expression, timezone) !== null;
}
