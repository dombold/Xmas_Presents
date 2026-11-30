import type { Metadata } from "next";
import { Suspense } from "react";
import PageHeading from "@/components/PageHeading";
import WishlistView from "@/components/WishlistView";
import { requireSession } from "@/lib/session";
import { loadFamily } from "@/lib/queries";
import { birthdayPassed, formatBirthday } from "@/lib/birthdays";
import { now } from "@/lib/years";

export const metadata: Metadata = { title: "Birthday Wishlist" };

export default function BirthdayWishlistPage({ searchParams }: PageProps<"/birthdays/wishlist">) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <PageHeading
        title="Birthday Wishlist"
        intro="Birthday present ideas for everyone (separate from the Christmas wishlist). Once someone buys an idea it disappears — except for the person it's for, until their birthday has passed."
      />
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Wishlist searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Wishlist({ searchParams }: { searchParams: PageProps<"/birthdays/wishlist">["searchParams"] }) {
  const session = await requireSession();
  const raw = (await searchParams).person;
  const { households, people } = await loadFamily();
  const birthdayPeople = people.filter((p) => p.inBirthdays);
  const byId = new Map(people.map((p) => [p.id, p]));
  const today = now();
  return (
    <WishlistView
      session={session}
      occasion="BIRTHDAY"
      households={households}
      people={birthdayPeople}
      everyone={people}
      requestedId={Array.isArray(raw) ? raw[0] : raw}
      basePath="/birthdays/wishlist"
      buyHref={(wishId) => `/birthdays/new?wish=${wishId}`}
      isOver={(person, year) => {
        const p = byId.get(person.id);
        return p ? birthdayPassed(p, year, today) : true;
      }}
      subtitle={(person) => {
        const p = byId.get(person.id);
        return p?.birthdayMonth != null && p.birthdayDay != null ? formatBirthday(p.birthdayMonth, p.birthdayDay) : null;
      }}
    />
  );
}
