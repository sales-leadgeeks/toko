import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { datetimeLocalToIso, isoToDatetimeLocal } from './datetime-local';
import { checkSchedule } from './schedule';

/** An admin's browser may run anywhere; the form always means WIB. */
describe.each(['America/Los_Angeles', 'Pacific/Kiritimati', 'Asia/Jakarta'])(
  'WIB schedule in a %s browser',
  (zone) => {
    let previous: string | undefined;

    beforeAll(() => {
      previous = process.env.TZ;
      process.env.TZ = zone;
    });

    afterAll(() => {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    });

    it.each([
      // [WIB wall clock, UTC instant]: midnight, month end, leap day, new year.
      ['2026-12-01T00:00', '2026-11-30T17:00:00.000Z'],
      ['2026-11-30T23:59', '2026-11-30T16:59:00.000Z'],
      ['2028-02-29T00:30', '2028-02-28T17:30:00.000Z'],
      ['2027-01-01T06:59', '2026-12-31T23:59:00.000Z'],
      ['2026-03-08T02:30', '2026-03-07T19:30:00.000Z'],
    ])('reads and shows %s as the same instant', (local, iso) => {
      expect(datetimeLocalToIso(local)).toBe(iso);
      expect(isoToDatetimeLocal(iso)).toBe(local);
    });

    it('orders two times that straddle midnight and a month end', () => {
      expect(checkSchedule('2026-11-30T23:59', '2026-12-01T00:00').problem).toBeNull();
      expect(checkSchedule('2026-12-01T00:00', '2026-11-30T23:59').problem).toBe('endBeforeStart');
      expect(checkSchedule('2026-12-01T00:00', '2026-12-01T00:00').problem).toBe('endBeforeStart');
      // Not real times in Los Angeles on this date (DST gap), but fine in WIB.
      expect(checkSchedule('2026-03-08T01:59', '2026-03-08T02:01').problem).toBeNull();
    });

    it('knows whether the end has passed in WIB', () => {
      // 00:00 WIB on 1 December.
      const now = new Date('2026-11-30T17:00:00.000Z');
      expect(checkSchedule('', '2026-12-01T00:00', now).endIsPast).toBe(true);
      expect(checkSchedule('', '2026-12-01T00:01', now).endIsPast).toBe(false);
      expect(checkSchedule('', '', now)).toEqual({ problem: null, endIsPast: false });
    });

    it('reports values that are not real dates', () => {
      expect(checkSchedule('2026-02-30T07:00', '').problem).toBe('startInvalid');
      expect(checkSchedule('', '2026-02-30T07:00').problem).toBe('endInvalid');
    });
  },
);
