/** Format a date in the user's local calendar, without UTC date shifts. */
export function localDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Same calendar day one year ago, clamped to February 28 for leap day. */
export function oneYearEarlier(date: Date): Date {
  const year = date.getFullYear() - 1;
  const month = date.getMonth();
  const day = Math.min(date.getDate(), new Date(year, month + 1, 0).getDate());
  return new Date(year, month, day);
}
