import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import BirthdayCountdown from "@/components/BirthdayCountdown";
import Sparkles from "@/components/Sparkles";
import { requireSession } from "@/lib/session";
import { birthdaySettlementKey, loadAllBirthdayGifts, loadBirthdaySettlements, loadFamily } from "@/lib/queries";
import { birthdayPassed, formatBirthday, nextBirthdayYear, sortByNextBirthday, upcomingBirthdays } from "@/lib/birthdays";
import { formatMoney, isHiddenFrom, settleUp, summarise } from "@/lib/split";
import { now } from "@/lib/years";

export const metadata: Metadata = { title: "Birthdays" };

export default function BirthdaysPage() {
  return (
    <>
      <section className="relative overflow-hidden bg-banner text-white">
        <Sparkles />
        <div className="relative mx-auto max-w-5xl px-4 py-10">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Birthday Presents</h1>
          <p className="mt-2 text-white/85">
            Add what you&apos;ve bought for someone&apos;s birthday and the cost is shared out between the other
            households.
          </p>
          <Suspense fallback={<div className="mt-6 h-40 max-w-md" />}>
            <Banner />
          </Suspense>
        </div>
      </section>
      <Suspense fallback={<p className="mx-auto max-w-5xl px-4 py-10 text-muted">Loading birthdays…</p>}>
        <Overview />
      </Suspense>
    </>
  );
}

async function Banner() {
  await requireSession();
  const { people } = await loadFamily();
  const birthdayPeople = people
    .filter((p) => p.inBirthdays)
    .map((p) => ({ name: p.name, birthdayMonth: p.birthdayMonth, birthdayDay: p.birthdayDay }));
  return (
    <BirthdayCountdown
      people={birthdayPeople}
      initialCount={upcomingBirthdays(birthdayPeople, now()).length}
    />
  );
}

async function Overview() {
  const session = await requireSession();
  const [{ households, people: everyone }, gifts, settlements] = await Promise.all([
    loadFamily(),
    loadAllBirthdayGifts(),
    loadBirthdaySettlements(),
  ]);
  const today = now();
  const people = sortByNextBirthday(
    everyone.filter((p) => p.inBirthdays),
    today,
  );
  const peopleById = new Map(everyone.map((p) => [p.id, p]));
  const inSplit = session.householdId !== null;

  const cards = people.map((p) => {
    const year = nextBirthdayYear(p, today);
    const mine = isHiddenFrom([p.id], session, peopleById);
    const forThem = gifts.filter((g) => g.recipientIds[0] === p.id);
    // Covered: presents that are shared out (not a shared login's own).
    const upcoming = forThem.filter((g) => g.year === year && g.buyerId !== null);
    // Earlier birthdays that still have payments nobody has ticked as received.
    const openYears = mine || !inSplit
      ? []
      : [...new Set(forThem.map((g) => g.year))]
          .filter((y) => y !== year && birthdayPassed(p, y, today))
          .filter((y) =>
            settleUp(summarise(forThem.filter((g) => g.year === y), households, everyone)).some(
              (t) => settlements.get(birthdaySettlementKey(y, p.id, t.fromId, t.toId)) !== t.amountCents,
            ),
          )
          .sort((a, b) => b - a);
    return {
      person: p,
      year,
      mine,
      count: upcoming.length,
      cents: upcoming.reduce((sum, g) => sum + g.costCents, 0),
      openYears,
    };
  });
  const dated = cards.filter((c) => c.person.birthdayMonth !== null);
  const undated = cards.filter((c) => c.person.birthdayMonth === null);
  const householdName = new Map(households.map((h) => [h.id, h.name]));

  return (
    <div className="mx-auto max-w-5xl space-y-12 px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-muted">
          Presents for you{session.householdId ? " and your household" : ""} are hidden so they stay a surprise.
        </p>
        <Link href="/birthdays/wishlist" className="btn-primary">
          + Add to Wishlist
        </Link>
      </div>

      <section aria-labelledby="upcoming">
        <h2 id="upcoming" className="mb-4 text-2xl font-bold">
          Coming up
        </h2>
        {dated.length === 0 ? (
          <p className="text-muted">No birthdays have been added yet.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {dated.map((c) => (
              <BirthdayCard key={c.person.id} card={c} household={householdName.get(c.person.householdId ?? "")} />
            ))}
          </ul>
        )}
      </section>

      {undated.length > 0 && (
        <section aria-labelledby="undated">
          <h2 id="undated" className="mb-1 text-2xl font-bold">
            Birthday not set yet
          </h2>
          <p className="mb-4 text-sm text-muted">You can still add wishlist ideas and presents for them.</p>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {undated.map((c) => (
              <BirthdayCard key={c.person.id} card={c} household={householdName.get(c.person.householdId ?? "")} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

type Card = {
  person: { id: string; name: string; birthdayMonth: number | null; birthdayDay: number | null };
  year: number;
  mine: boolean;
  count: number;
  cents: number;
  openYears: number[];
};

function BirthdayCard({ card, household }: { card: Card; household: string | undefined }) {
  const { person, year, mine, count, cents, openYears } = card;
  const date =
    person.birthdayMonth !== null && person.birthdayDay !== null
      ? formatBirthday(person.birthdayMonth, person.birthdayDay)
      : null;
  return (
    <li className="card flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">{person.name}</h3>
          <p className="text-sm text-muted">{household ?? "Everyone shares"}</p>
        </div>
        {date && (
          <p className="rounded-full border border-gold px-3 py-1 text-sm font-semibold whitespace-nowrap">
            <span aria-hidden>🎂</span> {date}
          </p>
        )}
      </div>
      <p className="mt-4 flex items-center justify-between gap-2 text-sm">
        <span>
          <span aria-hidden>{count > 0 ? "✅" : "⬜"}</span> {count > 0 ? "Covered" : "Nothing yet"} for {year}
        </span>
        {/* Yourself and your own household: the tick only — no amounts or counts. */}
        {!mine && count > 0 && (
          <span className="tabular-nums">
            {formatMoney(cents)}
            {count > 1 ? ` (${count})` : ""}
          </span>
        )}
      </p>
      {openYears.length > 0 && (
        <p className="mt-2 text-sm font-medium">
          <Link href={`/birthdays/${person.id}?year=${openYears[0]}`} className="text-primary underline">
            Settle up still open for {openYears.join(", ")}
          </Link>
        </p>
      )}
      <div className="mt-auto flex flex-wrap gap-x-4 gap-y-2 pt-4 text-sm font-medium">
        {!mine && (
          <Link href={`/birthdays/${person.id}?year=${year}`} className="text-primary hover:underline">
            Presents &amp; costs →
          </Link>
        )}
        <Link href={`/birthdays/wishlist?person=${person.id}`} className="text-primary hover:underline">
          Wishlist →
        </Link>
      </div>
    </li>
  );
}
