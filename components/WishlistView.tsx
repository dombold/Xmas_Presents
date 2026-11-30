import Link from "next/link";
import WishlistForm from "@/components/WishlistForm";
import DeleteWishButton from "@/components/DeleteWishButton";
import WishThumbnail from "@/components/WishThumbnail";
import { loadWishlist, type Occasion } from "@/lib/queries";
import { canDeleteWish, isWishVisible, linkLabel } from "@/lib/permissions";
import { isHiddenFrom } from "@/lib/split";
import type { Session } from "@/lib/session";

type WishPerson = { id: string; name: string; householdId: string | null };

type Props = {
  session: Session;
  occasion: Occasion;
  households: { id: string; name: string }[];
  /** Everyone whose list can be shown, in order. */
  people: WishPerson[];
  /** Every person (for the household check), not just those listed. */
  everyone: WishPerson[];
  requestedId: string | undefined;
  /** e.g. "/wishlist": the person picker links to `${basePath}?person=`. */
  basePath: string;
  /** Where "I've bought this" goes for an idea. */
  buyHref: (wishId: string, personId: string) => string;
  /** Whether that person's occasion in a given year is over (bought ideas then drop off their list). */
  isOver: (person: WishPerson, year: number) => boolean;
  /** Extra line under a person's name in the picker (e.g. their birthday). */
  subtitle?: (person: WishPerson) => string | null;
};

/** One person's wishlist with the person picker beside it. Shared by the Christmas and Birthday wishlists. */
export default async function WishlistView({
  session,
  occasion,
  households,
  people,
  everyone,
  requestedId,
  basePath,
  buyHref,
  isOver,
  subtitle,
}: Props) {
  const person = people.find((p) => p.id === requestedId) ?? people.find((p) => p.id === session.personId) ?? people[0];

  const groups = [
    ...households.map((h) => ({ id: h.id, label: h.name, members: people.filter((p) => p.householdId === h.id) })),
    { id: "shared", label: "Everyone shares", members: people.filter((p) => p.householdId === null) },
  ].filter((g) => g.members.length > 0);

  const items = person
    ? (await loadWishlist(person.id, occasion)).filter((w) =>
        isWishVisible(w, session, (year) => isOver(person, year)),
      )
    : [];
  const isMe = person?.id === session.personId;
  // You can only record a present for someone outside your own household (and not yourself).
  const canBuy = person ? !isHiddenFrom([person.id], session, new Map(everyone.map((p) => [p.id, p]))) : false;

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
                const sub = subtitle?.(p);
                return (
                  <li key={p.id}>
                    <Link
                      href={`${basePath}?person=${p.id}`}
                      aria-current={current ? "page" : undefined}
                      className={`block rounded-md px-2 py-1 text-sm font-medium ${
                        current ? "bg-primary text-primary-foreground" : "hover:text-primary"
                      }`}
                    >
                      {p.name}
                      {p.id === session.personId ? " (you)" : ""}
                      {sub && (
                        <span className={`block text-xs font-normal ${current ? "" : "text-muted"}`}>{sub}</span>
                      )}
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
                  <WishThumbnail imageUrl={w.imageUrl} url={w.url} label={w.text ?? (w.url ? linkLabel(w.url) : "idea")} />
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
                  <div className="flex w-full items-center justify-end gap-4 sm:w-auto">
                    {canBuy && w.claimedYear === null && (
                      <Link href={buyHref(w.id, person.id)} className="text-sm font-medium text-accent hover:underline">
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
            <WishlistForm key={person.id} personId={person.id} occasion={occasion} />
          </div>
        </section>
      ) : (
        <p className="text-muted">Nobody to show yet.</p>
      )}
    </div>
  );
}
