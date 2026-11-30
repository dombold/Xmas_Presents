import type { Metadata } from "next";
import { Suspense } from "react";
import PageHeading from "@/components/PageHeading";
import WishlistView from "@/components/WishlistView";
import { requireSession } from "@/lib/session";
import { loadFamily } from "@/lib/queries";
import { christmasOver } from "@/lib/permissions";
import { currentYear } from "@/lib/years";

export const metadata: Metadata = { title: "Wishlist" };

export default function WishlistPage({ searchParams }: PageProps<"/wishlist">) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <PageHeading
        title="Christmas Wishlist"
        intro="Present ideas for everyone. Once someone buys an idea it disappears from the list — except for the person it's for, so it stays a surprise."
      />
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Wishlist searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Wishlist({ searchParams }: { searchParams: PageProps<"/wishlist">["searchParams"] }) {
  const session = await requireSession();
  const raw = (await searchParams).person;
  const { households, people } = await loadFamily();
  const over = christmasOver(currentYear());
  return (
    <WishlistView
      session={session}
      occasion="CHRISTMAS"
      households={households}
      people={people.filter((p) => !p.retired)}
      everyone={people}
      requestedId={Array.isArray(raw) ? raw[0] : raw}
      basePath="/wishlist"
      buyHref={(wishId) => `/presents/new?wish=${wishId}`}
      isOver={(_person, year) => over(year)}
    />
  );
}
