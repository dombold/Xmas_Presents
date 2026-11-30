import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import SettleToggle from "@/components/SettleToggle";
import YearSelect from "@/components/YearSelect";
import { requireSession } from "@/lib/session";
import { birthdaySettlementKey, loadBirthdayGiftYears, loadBirthdayGifts, loadBirthdaySettlements, loadFamily } from "@/lib/queries";
import { birthdayDate, birthdayPassed, formatBirthdayDate, nextBirthdayYear } from "@/lib/birthdays";
import { formatMoney, isHiddenFrom, settleUp, summarise } from "@/lib/split";
import { canEditGift } from "@/lib/permissions";
import { now, parseYear } from "@/lib/years";

export const metadata: Metadata = { title: "Birthday" };

export default function BirthdayPage({ params, searchParams }: PageProps<"/birthdays/[personId]">) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Birthday params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Birthday({
  params,
  searchParams,
}: Pick<PageProps<"/birthdays/[personId]">, "params" | "searchParams">) {
  const session = await requireSession();
  const { personId } = await params;
  const raw = (await searchParams).year;
  const { households, people } = await loadFamily();
  const person = people.find((p) => p.id === personId);
  const giftYears = person ? await loadBirthdayGiftYears(person.id) : [];
  if (!person || (!person.inBirthdays && giftYears.length === 0)) notFound();

  const today = now();
  const nextYear = nextBirthdayYear(person, today);
  const year = raw === undefined ? nextYear : parseYear(raw);
  const peopleById = new Map(people.map((p) => [p.id, p]));
  const wishlistLink = (
    <Link href={`/birthdays/wishlist?person=${person.id}`} className="btn-secondary">
      {person.name}&apos;s wishlist
    </Link>
  );

  // Your own (or your household's) birthday: nothing about its presents reaches you. Your household
  // doesn't pay towards it either, so there's nothing for you to settle.
  if (isHiddenFrom([person.id], session, peopleById)) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {person.id === session.personId ? "Your birthday" : `${person.name}'s birthday`}
        </h1>
        <p className="card p-5">
          <span aria-hidden>🤫</span> Presents for {person.id === session.personId ? "you" : person.name} are hidden so
          they stay a surprise.
        </p>
        <div className="flex flex-wrap gap-3">
          {wishlistLink}
          <Link href="/birthdays" className="btn-secondary">
            All birthdays
          </Link>
        </div>
      </div>
    );
  }

  const [gifts, settlements] = await Promise.all([
    loadBirthdayGifts(person.id, year),
    loadBirthdaySettlements(person.id, year),
  ]);
  const summary = summarise(gifts, households, people);
  const transfers = settleUp(summary).map((t) => ({
    ...t,
    settled: settlements.get(birthdaySettlementKey(year, person.id, t.fromId, t.toId)) === t.amountCents,
  }));
  const allSettled = transfers.length > 0 && transfers.every((t) => t.settled);
  const sharedGifts = gifts.filter((g) => g.buyerId !== null);
  const totalSpentCents = sharedGifts.reduce((sum, g) => sum + g.costCents, 0);
  const inSplit = session.householdId !== null;
  // Their own household never pays towards their birthday, so it's left out of the balances.
  const payers = summary.filter((s) => s.householdId !== person.householdId);
  const householdName = new Map(households.map((h) => [h.id, h.name]));
  const years = [...new Set([nextYear, ...giftYears])].sort((a, b) => b - a);
  const date =
    person.birthdayMonth !== null && person.birthdayDay !== null
      ? formatBirthdayDate(birthdayDate(person.birthdayMonth, person.birthdayDay, year))
      : null;
  const over = birthdayPassed(person, year, today);

  return (
    <div className="space-y-12">
      <div>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          <span aria-hidden>🎂</span> {person.name}&apos;s birthday {year}
        </h1>
        <p className="mt-2 text-muted">
          {date ? `${date}${over ? " (passed)" : ""}` : "Birthday date not set yet"} ·{" "}
          {person.householdId
            ? `shared by every household except ${householdName.get(person.householdId)}`
            : "shared by every household"}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <YearSelect years={years} year={year} basePath={`/birthdays/${person.id}`} />
        <div className="flex flex-wrap gap-3">
          {wishlistLink}
          <Link href={`/birthdays/new?person=${person.id}&year=${year}`} className="btn-primary">
            + Add a Present
          </Link>
        </div>
      </div>

      {/* Present list */}
      <section aria-labelledby="presents">
        <h2 id="presents" className="mb-4 text-2xl font-bold">
          Presents
        </h2>
        {gifts.length === 0 ? (
          <p className="text-muted">
            No presents yet.{" "}
            <Link href={`/birthdays/new?person=${person.id}&year=${year}`} className="font-semibold text-primary underline">
              Add the first one
            </Link>
            .
          </p>
        ) : (
          <ul className="card divide-y divide-border">
            {gifts.map((g) => (
              <li key={g.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{g.description}</p>
                  <p className="text-sm text-muted">
                    Bought by{" "}
                    {g.buyerId ? householdName.get(g.buyerId) : `${g.enteredBy?.name ?? "someone"} · not shared`}
                    {g.enteredBy ? ` · added by ${g.enteredBy.name}` : ""}
                    {g.note ? ` · ${g.note}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-semibold tabular-nums">{formatMoney(g.costCents)}</span>
                  {canEditGift(g, session) && (
                    <Link
                      href={`/birthdays/presents/${g.id}/edit`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Edit
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Balances */}
      {inSplit && (
        <section aria-labelledby="balances">
          <h2 id="balances" className="mb-4 text-2xl font-bold">
            Balances
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {payers.map((s) => (
              <div key={s.householdId} className="card p-5">
                <h3 className="font-semibold">{s.name}</h3>
                <dl className="mt-3 space-y-1 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted">Spent</dt>
                    <dd className="tabular-nums">{formatMoney(s.spentCents)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted">Their share</dt>
                    <dd className="tabular-nums">{formatMoney(s.shareCents)}</dd>
                  </div>
                  <div className="flex justify-between border-t border-border pt-2 font-semibold">
                    <dt>{s.balanceCents > 0 ? "Is owed" : s.balanceCents < 0 ? "Owes" : "Square"}</dt>
                    <dd
                      className={`tabular-nums ${s.balanceCents > 0 ? "text-accent" : s.balanceCents < 0 ? "text-primary" : ""}`}
                    >
                      {formatMoney(Math.abs(s.balanceCents))}
                    </dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Settle up */}
      {inSplit && (
        <section aria-labelledby="settle">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h2 id="settle" className="text-2xl font-bold">
              Settle up
            </h2>
            {allSettled && (
              <span className="rounded-full bg-banner px-3 py-1 text-sm font-semibold text-white">✓ Settled up</span>
            )}
          </div>
          {transfers.length === 0 ? (
            <p className="text-muted">
              Everyone is square{sharedGifts.length === 0 ? " — no presents added yet" : ""}.
            </p>
          ) : (
            <>
              {!allSettled && (
                <p className="mb-3 text-sm text-muted">The household being paid ticks each payment once it arrives.</p>
              )}
              <ul className={`card divide-y divide-border ${allSettled ? "border-accent" : ""}`}>
                {transfers.map((t) => (
                  <li
                    key={`${t.fromId}-${t.toId}`}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4"
                  >
                    <span className={t.settled ? "text-muted" : ""}>
                      <strong>{t.fromName}</strong> pays <strong>{t.toName}</strong>{" "}
                      <span className="font-semibold tabular-nums">{formatMoney(t.amountCents)}</span>
                    </span>
                    <SettleToggle
                      year={year}
                      fromId={t.fromId}
                      toId={t.toId}
                      settled={t.settled}
                      canTick={session.householdId === t.toId || session.isAdmin}
                      payee={t.toName}
                      birthdayPersonId={person.id}
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
          {sharedGifts.length > 0 && (
            <p className="mt-4 flex justify-between gap-4 border-t-2 border-border pt-3 font-semibold">
              <span>
                Total spent on {person.name}&apos;s birthday {year}
              </span>
              <span className="tabular-nums">{formatMoney(totalSpentCents)}</span>
            </p>
          )}
        </section>
      )}
    </div>
  );
}
