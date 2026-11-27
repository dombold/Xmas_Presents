import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import PageHeading from "@/components/PageHeading";
import WishlistForm from "@/components/WishlistForm";
import DeleteWishButton from "@/components/DeleteWishButton";
import { requireSession } from "@/lib/session";
import { loadFamily, loadWishlist } from "@/lib/queries";
import { canDeleteWish, isWishVisible, linkLabel } from "@/lib/permissions";
import { isHiddenFrom } from "@/lib/split";
import { currentYear } from "@/lib/years";

export const metadata: Metadata = { title: "Wishlist" };

export default function WishlistPage({ searchParams }: PageProps<"/wishlist">) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <PageHeading
        title="Wishlist"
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
  const { households, people: everyone } = await loadFamily();
  const people = everyone.filter((p) => !p.retired);
  const requested = Array.isArray(raw) ? raw[0] : raw;
  const person = people.find((p) => p.id === requested) ?? people.find((p) => p.id === session.personId) ?? people[0];

  const groups = [
    ...households.map((h) => ({ id: h.id, label: h.name, members: people.filter((p) => p.householdId === h.id) })),
    { id: "shared", label: "Everyone shares", members: people.filter((p) => p.householdId === null) },
  ].filter((g) => g.members.length > 0);

  const thisYear = currentYear();
  const items = person ? (await loadWishlist(person.id)).filter((w) => isWishVisible(w, session, thisYear)) : [];
  const isMe = person?.id === session.personId;
  // You can only record a present for someone outside your own household (and not yourself).
  const canBuy = person ? !isHiddenFrom([person.id], session, new Map(people.map((p) => [p.id, p]))) : false;

  return (
    <div className="grid gap-8 lg:grid-cols-[16rem_1fr]">
      <nav aria-label="Whose wishlist" className="space-y-4">
        {groups.map((g) => (
          <div key={g.id} className="card p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
              {g.label}
              {g.id === session.householdId ? " (your household)" : ""}
            </p>
            <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
              {g.members.map((p) => {
                const current = p.id === person?.id;
                return (
                  <li key={p.id}>
                    <Link
                      href={`/wishlist?person=${p.id}`}
                      aria-current={current ? "page" : undefined}
                      className={`block rounded-md px-2 py-1 text-sm font-medium ${
                        current ? "bg-primary text-primary-foreground" : "hover:text-primary"
                      }`}
                    >
                      {p.name}
                      {p.id === session.personId ? " (you)" : ""}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {person ? (
        <section aria-labelledby="wishlist-heading" className="space-y-6">
          <h2 id="wishlist-heading" className="text-2xl font-bold">
            {isMe ? "Your wishlist" : `${person.name}'s wishlist`}
          </h2>

          {items.length === 0 ? (
            <p className="text-muted">No ideas yet{isMe ? " — add some below so people know what you'd like" : ""}.</p>
          ) : (
            <ul className="card divide-y divide-border">
              {items.map((w) => (
                <li key={w.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 p-4">
                  <div className="min-w-0 flex-1">
                    {w.text && <p className="font-medium break-words">{w.text}</p>}
                    {w.url && (
                      <a
                        href={w.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`break-all text-primary underline ${w.text ? "text-sm" : "font-medium"}`}
                      >
                        {w.text ? `View on ${linkLabel(w.url)}` : linkLabel(w.url)} ↗
                      </a>
                    )}
                    <p className="text-sm text-muted">
                      Added by {w.addedById === session.personId ? "you" : (w.addedBy?.name ?? "someone")}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    {canBuy && w.claimedYear === null && (
                      <Link
                        href={`/presents/new?wish=${w.id}`}
                        className="text-sm font-medium text-accent hover:underline"
                      >
                        I&apos;ve bought this
                      </Link>
                    )}
                    {canDeleteWish(w, session) && <DeleteWishButton id={w.id} />}
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="card p-5">
            <h3 className="font-semibold">Add an idea{isMe ? "" : ` for ${person.name}`}</h3>
            {/* Keyed by person so the fields clear when switching lists. */}
            <WishlistForm key={person.id} personId={person.id} />
          </div>
        </section>
      ) : (
        <p className="text-muted">Nobody to show yet.</p>
      )}
    </div>
  );
}
