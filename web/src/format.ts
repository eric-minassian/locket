import type { DateTime } from 'effect';

/** A note's time: the time of day today, the date before. */
export function when(time: DateTime.Utc): string {
  const date = new Date(time.epochMilliseconds);
  const today = new Date().toDateString() === date.toDateString();
  return today
    ? date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
