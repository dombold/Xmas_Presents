import type { Metadata } from "next";
import { Suspense } from "react";
import GiftForm from "@/components/GiftForm";
import PageHeading from "@/components/PageHeading";
import { requireSession } from "@/lib/session";
import { loadClaimableWishes, loadFamily } from "@/lib/queries";
import { canBeBuyer } from "@/lib/permissions";
import { isHiddenFrom } from "@/lib/split";
import { parseYear } from "@/lib/years";

export const metadata: Metadata = { title: "Add a Present" };

export default function NewPresentPage({ searchParams }: PageProps<"/presents/new">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <PageHeading
        title="Add a Present"
        intro="Enter something you've bought so nobody doubles up — household presents are shared out automatically."
      />
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <NewPresent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewPresent({ searchParams }: { searchParams: PageProps<"/presents/new">["searchParams"] }) {
  const session = await requireSession();
  const params = await searchParams;
  const year = parseYear(params.year);
  const wish = Array.isArray(params.wish) ? params.wish[0] : params.wish;
  const { households, people } = await loadFamily();
  const current = people.filter((p) => !p.retired);
  // Ideas only for people you can buy for (not yourself or your own household).
  const peopleById = new Map(people.map((p) => [p.id, p]));
  const buyable = current.filter((p) => !isHiddenFrom([p.id], session, peopleById)).map((p) => p.id);
  const wishes = await loadClaimableWishes(buyable, "CHRISTMAS");
  return (
    <GiftForm
      households={households}
      people={current}
      year={year}
      buyerId={session.householdId}
      buyerName={households.find((h) => h.id === session.householdId)?.name ?? session.name}
      buyers={
        session.isAdmin
          ? current.filter(canBeBuyer).map(({ id, name, householdId }) => ({ id, name, householdId }))
          : undefined
      }
      viewerHouseholdId={session.householdId}
      viewerPersonId={session.personId}
      cancelHref={`/christmas?year=${year}`}
      wishes={wishes}
      initialWishId={wish}
    />
  );
}
