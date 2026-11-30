// Pure date helpers for the Birthdays section (viewer's local time zone, like lib/christmas.ts).
// No DB or React imports, so server pages, actions and client components agree.

export type BirthdayRef = { birthdayMonth: number | null; birthdayDay: number | null };

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function isLeap(year: number) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Local midnight of a birthday in a given year; 29 February falls on the 28th in other years. */
export function birthdayDate(month: number, day: number, year: number): Date {
  const d = month === 2 && day === 29 && !isLeap(year) ? 28 : day;
  return new Date(year, month - 1, d);
}

function startOfDay(now: Date) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/** The next birthday on or after today (today's birthday counts as this year's). */
export function nextOccurrence(month: number, day: number, now: Date): { date: Date; year: number } {
  const today = startOfDay(now);
  const thisYear = birthdayDate(month, day, now.getFullYear());
  if (thisYear >= today) return { date: thisYear, year: now.getFullYear() };
  return { date: birthdayDate(month, day, now.getFullYear() + 1), year: now.getFullYear() + 1 };
}

/** True once the whole of that year's birthday is over. */
export function hasPassed(month: number, day: number, year: number, now: Date): boolean {
  return startOfDay(now) > birthdayDate(month, day, year);
}

/** Whether a person's birthday in `year` is over; with no birthday set, once that year is over. */
export function birthdayPassed(person: BirthdayRef, year: number, now: Date): boolean {
  if (person.birthdayMonth === null || person.birthdayDay === null) return year < now.getFullYear();
  return hasPassed(person.birthdayMonth, person.birthdayDay, year, now);
}

/** The birthday year a new present for this person counts towards: their next birthday. */
export function nextBirthdayYear(person: BirthdayRef, now: Date): number {
  if (person.birthdayMonth === null || person.birthdayDay === null) return now.getFullYear();
  return nextOccurrence(person.birthdayMonth, person.birthdayDay, now).year;
}

/** The soonest upcoming birthday and everyone who shares it (for the banner), or null if none are set. */
export function nextBirthdays<P extends BirthdayRef>(people: P[], now: Date): { date: Date; people: P[] } | null {
  let best: { date: Date; people: P[] } | null = null;
  for (const p of people) {
    if (p.birthdayMonth === null || p.birthdayDay === null) continue;
    const { date } = nextOccurrence(p.birthdayMonth, p.birthdayDay, now);
    if (!best || date < best.date) best = { date, people: [p] };
    else if (date.getTime() === best.date.getTime()) best.people.push(p);
  }
  return best;
}

/** How close a later birthday must be to the next one to share the banner. */
export const BANNER_WINDOW_DAYS = 14;

/**
 * The banner's birthdays: the next one, plus any others within `windowDays` of it, grouped by date
 * (people sharing a day share a countdown), soonest first. Empty if no birthdays are set.
 */
export function upcomingBirthdays<P extends BirthdayRef>(
  people: P[],
  now: Date,
  windowDays = BANNER_WINDOW_DAYS,
): { date: Date; people: P[] }[] {
  const byDate = new Map<number, { date: Date; people: P[] }>();
  for (const p of people) {
    if (p.birthdayMonth === null || p.birthdayDay === null) continue;
    const { date } = nextOccurrence(p.birthdayMonth, p.birthdayDay, now);
    const group = byDate.get(date.getTime());
    if (group) group.people.push(p);
    else byDate.set(date.getTime(), { date, people: [p] });
  }
  const groups = [...byDate.values()].sort((a, b) => a.date.getTime() - b.date.getTime());
  if (groups.length === 0) return [];
  const first = groups[0].date;
  // Calendar days (not ms), so a daylight-saving change in between doesn't shift the cut-off.
  const limit = new Date(first.getFullYear(), first.getMonth(), first.getDate() + windowDays);
  return groups.filter((g) => g.date <= limit);
}

/** People with a birthday set, soonest next birthday first, then the rest in their given order. */
export function sortByNextBirthday<P extends BirthdayRef>(people: P[], now: Date): P[] {
  const key = (p: P) =>
    p.birthdayMonth === null || p.birthdayDay === null
      ? Infinity
      : nextOccurrence(p.birthdayMonth, p.birthdayDay, now).date.getTime();
  return [...people].sort((a, b) => key(a) - key(b));
}

/** "15 January" */
export function formatBirthday(month: number, day: number): string {
  return `${day} ${MONTHS[month - 1]}`;
}

/** "Friday 15 January 2027" */
export function formatBirthdayDate(date: Date): string {
  return date.toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

/** "A", "A & B", "A, B & C" */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;
}

export type BirthdayCountdownState =
  | { kind: "counting"; days: number; hours: number; minutes: number; seconds: number }
  | { kind: "today" };

/** Time left until a birthday's local midnight, or "today" on the day itself. */
export function birthdayCountdown(month: number, day: number, now: Date): BirthdayCountdownState {
  const { date } = nextOccurrence(month, day, now);
  if (date.getTime() === startOfDay(now).getTime()) return { kind: "today" };
  let s = Math.max(0, Math.floor((date.getTime() - now.getTime()) / 1000));
  const days = Math.floor(s / 86_400);
  s -= days * 86_400;
  const hours = Math.floor(s / 3_600);
  s -= hours * 3_600;
  const minutes = Math.floor(s / 60);
  return { kind: "counting", days, hours, minutes, seconds: s - minutes * 60 };
}
