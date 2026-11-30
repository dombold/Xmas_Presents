"use client";

import { useSyncExternalStore } from "react";
import { birthdayCountdown, formatBirthdayDate, joinNames, nextBirthdays } from "@/lib/birthdays";

export type CountdownPerson = { name: string; birthdayMonth: number | null; birthdayDay: number | null };

// A once-a-second clock in the viewer's own time zone (same approach as ChristmasCountdown).
function subscribe(onTick: () => void) {
  const id = setInterval(onTick, 1000);
  return () => clearInterval(id);
}
const getSecond = () => Math.floor(Date.now() / 1000);
const getServerSecond = () => null;

const pad = (n: number) => String(n).padStart(2, "0");

function Tile({ value, label, animate }: { value: string; label: string; animate?: boolean }) {
  return (
    <div className="relative overflow-hidden rounded-xl border-t-2 border-gold bg-white/10 px-1 py-3 text-center shadow-[0_8px_24px_-12px_rgb(0_0_0/0.55)] ring-1 ring-white/15 backdrop-blur-md sm:py-4">
      <span
        key={animate ? value : undefined}
        className={`block text-3xl font-bold tracking-tight tabular-nums text-white sm:text-5xl ${animate ? "countdown-tick" : ""}`}
      >
        {value}
      </span>
      <span className="mt-1 block text-[0.7rem] font-semibold uppercase tracking-[0.15em] text-white/80 sm:text-xs">
        {label}
      </span>
    </div>
  );
}

/** Counts down to the next birthday (or birthdays, if several share the day). */
export default function BirthdayCountdown({ people }: { people: CountdownPerson[] }) {
  const second = useSyncExternalStore(subscribe, getSecond, getServerSecond);
  const now = second === null ? null : new Date(second * 1000);
  const next = now ? nextBirthdays(people, now) : null;

  if (now && !next) {
    return <p className="mt-6 text-white/85">No birthdays have been added yet.</p>;
  }
  const first = next?.people[0];
  const state = now && first ? birthdayCountdown(first.birthdayMonth!, first.birthdayDay!, now) : null;
  const names = next ? joinNames(next.people.map((p) => p.name)) : "";

  if (state?.kind === "today") {
    return (
      <p className="countdown-merry mt-6 text-3xl font-bold text-white sm:text-4xl">
        <span aria-hidden>🎂</span> Happy Birthday, {names}! <span aria-hidden>🎉</span>
      </p>
    );
  }

  return (
    <div className="mt-6 max-w-md">
      {/* Reserve the line's height before the clock starts so nothing jumps. */}
      <p className="min-h-[1.75rem] text-lg font-semibold text-gold">
        {next ? (
          <>
            Next up: {names} <span className="font-normal text-white/85">· {formatBirthdayDate(next.date)}</span>
          </>
        ) : (
          " "
        )}
      </p>
      <p className="sr-only">
        {state ? `${state.days} days until ${names}'s birthday` : "Counting down to the next birthday"}
      </p>
      <div aria-hidden className="mt-3 grid grid-cols-4 gap-2 sm:gap-3">
        <Tile value={state ? String(state.days) : "–"} label={state?.days === 1 ? "Day" : "Days"} />
        <Tile value={state ? pad(state.hours) : "––"} label="Hours" />
        <Tile value={state ? pad(state.minutes) : "––"} label="Mins" />
        <Tile value={state ? pad(state.seconds) : "––"} label="Secs" animate={state !== null} />
      </div>
    </div>
  );
}
