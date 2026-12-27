/**
 * Checks for a start/end pair of WIB `datetime-local` values (vouchers, flash sales). Everything is
 * compared as instants after the WIB conversion, so the browser's own time zone never matters.
 */
import { datetimeLocalToIso } from './datetime-local';

export type ScheduleProblem =
  /** A value that is not a real date and time. */
  | 'startInvalid'
  | 'endInvalid'
  /** The end is at or before the start. */
  | 'endBeforeStart';

export interface ScheduleCheck {
  problem: ScheduleProblem | null;
  /** The end has already passed: allowed, but nothing will be offered any more. */
  endIsPast: boolean;
}

function instant(value: string): number | null {
  const iso = datetimeLocalToIso(value);
  return iso ? Date.parse(iso) : null;
}

/** Empty values mean "not set"; callers that need both dates check that themselves. */
export function checkSchedule(start: string, end: string, now: Date = new Date()): ScheduleCheck {
  const startAt = start ? instant(start) : null;
  const endAt = end ? instant(end) : null;
  if (start && startAt === null) return { problem: 'startInvalid', endIsPast: false };
  if (end && endAt === null) return { problem: 'endInvalid', endIsPast: false };
  return {
    problem: startAt !== null && endAt !== null && endAt <= startAt ? 'endBeforeStart' : null,
    endIsPast: endAt !== null && endAt <= now.getTime(),
  };
}
