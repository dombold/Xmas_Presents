import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import GiftForm from "@/components/GiftForm";
import PageHeading from "@/components/PageHeading";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { loadClaimableWishes, loadFamily } from "@/lib/queries";
import { nextBirthdayYear } from "@/lib/birthdays";
import { canBeBuyer } from "@/lib/permissions";
import { isHiddenFrom } from "@/lib/split";
import { now, parseYear } from "@/lib/years";

export const metadata: Metadata = { title: "Add a Birthday Present" };

export default function NewBirthdayPresentPage({ searchParams }: PageProps<"/birthdays/new">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <PageHeading
        title="Add a Birthday Present"
        intro="Enter something you've bought so nobody doubles up — the cost is shared out between the other households."
      />
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <NewPresent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function NewPresent({ searchParams }: { searchParams: PageProps<"/birthdays/new">["searchParams"] }) {
  const session = await requireSession();
  const params = await searchParams;
  const wishId = first(params.wish);
  // "I've bought this" on the wishlist only passes the idea; its person comes from the database.
  const wish = wishId
    ? await prisma.wishlistItem.findFirst({ where: { id: wishId, occasion: "BIRTHDAY" }, select: { personId: true } })
    : null;
  const personId = wish?.personId ?? first(params.person);
  const { households, people } = await loadFamily();
  const person = people.find((p) => p.id === personId && p.inBirthdays);
  const peopleById = new Map(people.map((p) => [p.id, p]));

  if (!person) {
    // No-one chosen yet: pick whose birthday it is.
    const choices = people.filter((p) => p.inBirthdays && !isHiddenFrom([p.id], session, peopleById));
    if (personId) notFound();
    return (
      <div>
        <p className="font-semibold">Whose birthday is it for?</p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {choices.map((p) => (
            <li key={p.id}>
              <Link href={`/birthdays/new?person=${p.id}`} className="btn-secondary">
                {p.name}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  if (isHiddenFrom([person.id], session, peopleById)) {
    return <p>You can&apos;t add presents for yourself or your own household — they&apos;re kept a surprise.</p>;
  }

  const year = params.year === undefined ? nextBirthdayYear(person, now()) : parseYear(params.year);
  const wishes = await loadClaimableWishes([person.id], "BIRTHDAY");
  return (
    <GiftForm
      households={households}
      people={people.filter((p) => !p.retired)}
      year={year}
      buyerId={session.householdId}
      buyerName={households.find((h) => h.id === session.householdId)?.name ?? session.name}
      buyers={
        session.isAdmin
          ? people.filter(
              // Not the birthday person or their household: they can't be the buyer.
              (p) => canBeBuyer(p) && !isHiddenFrom([person.id], { personId: p.id, householdId: p.householdId }, peopleById),
            ).map(({ id, name, householdId }) => ({ id, name, householdId }))
          : undefined
      }
      viewerHouseholdId={session.householdId}
      viewerPersonId={session.personId}
      cancelHref={`/birthdays/${person.id}?year=${year}`}
      birthdayFor={{ id: person.id, name: person.name }}
      wishes={wishes}
      initialWishId={wishId}
    />
  );
}
