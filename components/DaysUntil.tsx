"use client";

import { useSyncExternalStore } from "react";
import { countdownTo } from "@/lib/christmas";
import { birthdayCountdown, joinNames, nextBirthdays } from "@/lib/birthdays";
import type { CountdownPerson } from "@/components/BirthdayCountdown";

// Updates once a minute; days are all the landing page shows. Worked out in the viewer's time zone.
function subscribe(onTick: () => void) {
  const id = setInterval(onTick, 60_000);
  return () => clearInterval(id);
}
const getMinute = () => Math.floor(Date.now() / 60_000);
const getServerMinute = () => null;

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/** "24 days until Christmas" or "Next birthday: A · 46 days", with a placeholder before hydration. */
export default function DaysUntil({ to, people = [] }: { to: "christmas" | "birthday"; people?: CountdownPerson[] }) {
  const minute = useSyncExternalStore(subscribe, getMinute, getServerMinute);
  let text = " ";
  if (minute !== null) {
    const now = new Date(minute * 60_000);
    if (to === "christmas") {
      const s = countdownTo(now);
      text = s.kind === "christmas" ? "It's Christmas Day!" : `${days(s.days)} until Christmas`;
    } else {
      const next = nextBirthdays(people, now);
      if (!next) text = "No birthdays added yet";
      else {
        const p = next.people[0];
        const s = birthdayCountdown(p.birthdayMonth!, p.birthdayDay!, now);
        const names = joinNames(next.people.map((x) => x.name));
        text = s.kind === "today" ? `It's ${names}'s birthday today!` : `Next: ${names} in ${days(s.days)}`;
      }
    }
  }
  return <span className="block min-h-[1.5rem]">{text}</span>;
}
