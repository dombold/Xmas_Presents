"use client";

import { useSyncExternalStore } from "react";
import { birthdayCountdown, formatBirthdayDate, joinNames, upcomingBirthdays } from "@/lib/birthdays";

export type CountdownPerson = { name: string; birthdayMonth: number | null; birthdayDay: number | null };

// A once-a-second clock in the viewer's own time zone (same approach as ChristmasCountdown).
function subscribe(onTick: () => void) {
  const id = setInterval(onTick, 1000);
  return () => clearInterval(id);
}
const getSecond = () => Math.floor(Date.now() / 1000);
const getServerSecond = () => null;

const pad = (n: number) => String(n).padStart(2, "0");

function Tile({ value, label, animate, compact }: { value: string; label: string; animate?: boolean; compact?: boolean }) {
  return (
    <div className="relative overflow-hidden rounded-xl border-t-2 border-gold bg-white/10 px-1 py-3 text-center shadow-[0_8px_24px_-12px_rgb(0_0_0/0.55)] ring-1 ring-white/15 backdrop-blur-md sm:py-4">
      <span
        key={animate ? value : undefined}
        className={`block font-bold tracking-tight tabular-nums text-white ${compact ? "text-3xl sm:text-4xl" : "text-3xl sm:text-5xl"} ${animate ? "countdown-tick" : ""}`}
      >
        {value}
      </span>
      <span className="mt-1 block text-[0.7rem] font-semibold uppercase tracking-[0.15em] text-white/80 sm:text-xs">
        {label}
      </span>
    </div>
  );
}

type Group = { date: Date; people: CountdownPerson[] };

/** One birthday's countdown (several people if they share the day). */
function Countdown({ group, now, lead, compact }: { group: Group | null; now: Date | null; lead: string; compact: boolean }) {
  const first = group?.people[0];
  const state = now && first ? birthdayCountdown(first.birthdayMonth!, first.birthdayDay!, now) : null;
  const names = group ? joinNames(group.people.map((p) => p.name)) : "";

  if (state?.kind === "today") {
    return (
      <div className={compact ? "flex min-h-40 items-center" : ""}>
        <p className="countdown-merry text-3xl font-bold text-white sm:text-4xl">
          <span aria-hidden>🎂</span> Happy Birthday, {names}! <span aria-hidden>🎉</span>
        </p>
      </div>
    );
  }

  return (
    <div>
      {/* Reserve the lines' height before the clock starts so nothing jumps. */}
      <p className={`text-lg font-semibold text-gold ${compact ? "min-h-[3.5rem]" : "min-h-[1.75rem]"}`}>
        {group ? (
          <>
            {lead}
            {names}
            {compact ? <br /> : " "}
            <span className="font-normal text-white/85">
              {compact ? "" : "· "}
              {formatBirthdayDate(group.date)}
            </span>
          </>
        ) : (
          " "
        )}
      </p>
      <p className="sr-only">
        {state ? `${state.days} days until ${names}'s birthday` : "Counting down to the next birthday"}
      </p>
      <div aria-hidden className="mt-3 grid grid-cols-4 gap-2 sm:gap-3">
        <Tile compact={compact} value={state ? String(state.days) : "–"} label={state?.days === 1 ? "Day" : "Days"} />
        <Tile compact={compact} value={state ? pad(state.hours) : "––"} label="Hours" />
        <Tile compact={compact} value={state ? pad(state.minutes) : "––"} label="Mins" />
        <Tile compact={compact} value={state ? pad(state.seconds) : "––"} label="Secs" animate={state !== null} />
      </div>
    </div>
  );
}

/**
 * Counts down to the next birthday, and to any others within two weeks of it, each with its own
 * countdown. `initialCount` (worked out on the server) reserves room before the clock starts.
 */
export default function BirthdayCountdown({ people, initialCount }: { people: CountdownPerson[]; initialCount: number }) {
  const second = useSyncExternalStore(subscribe, getSecond, getServerSecond);
  const now = second === null ? null : new Date(second * 1000);
  const groups: (Group | null)[] = now ? upcomingBirthdays(people, now) : Array(Math.max(1, initialCount)).fill(null);

  if (now && groups.length === 0) {
    return <p className="mt-6 text-white/85">No birthdays have been added yet.</p>;
  }
  if (groups.length === 1) {
    return (
      <div className="mt-6 max-w-md">
        <Countdown group={groups[0]} now={now} lead="Next up: " compact={false} />
      </div>
    );
  }
  return (
    <div className="mt-6">
      <p className="text-sm font-semibold uppercase tracking-[0.15em] text-white/80">
        Next up: {groups.length} birthdays close together
      </p>
      <ul className="mt-3 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map((g, i) => (
          <li key={g ? g.date.getTime() : i}>
            <Countdown group={g} now={now} lead="" compact />
          </li>
        ))}
      </ul>
    </div>
  );
}
