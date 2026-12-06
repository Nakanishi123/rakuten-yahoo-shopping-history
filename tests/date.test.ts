import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localDate, oneYearEarlier } from '../lib/date';
test('the default start date is one calendar year earlier, clamping leap days', () => {
  assert.equal(localDate(oneYearEarlier(new Date(2026,11,6))), '2025-12-06');
  assert.equal(localDate(oneYearEarlier(new Date(2024,1,29))), '2023-02-28');
  assert.equal(localDate(oneYearEarlier(new Date(2025,2,1))), '2024-03-01');
});
