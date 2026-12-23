"use client";

import { startTransition, useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { saveGift } from "@/app/actions";
import { formatMoney, giftShares, parseDollars, type HouseholdRef, type PersonRef } from "@/lib/split";
import { linkLabel } from "@/lib/permissions";

export type WishOption = { id: string; personId: string; text: string | null; url: string | null };

/** What a wishlist idea fills in: a description, and the link as the note (if it fits). */
function wishPrefill(w: WishOption) {
  return {
    description: (w.text || (w.url ? `Present from ${linkLabel(w.url)}` : "")).slice(0, 200),
    note: w.url && w.url.length <= 500 ? w.url : "",
  };
}

function wishLabel(w: WishOption) {
  return w.text ? (w.url ? `${w.text} (${linkLabel(w.url)})` : w.text) : w.url ? linkLabel(w.url) : "";
}

/** Someone an admin can add a present on behalf of. */
export type BuyerOption = { id: string; name: string; householdId: string | null };

type Props = {
  households: HouseholdRef[];
  people: PersonRef[];
  year: number;
  /** Fixed: your household for a new present, the original buyer when editing.
   *  Null: a shared person's own present, which isn't split. */
  buyerId: string | null;
  /** Shown as "Bought by" — the household, or the person for an unsplit present. */
  buyerName: string;
  /** Admins adding a new present: who it can be recorded as bought by (the viewer included).
   *  Replaces the fixed buyerId / buyerName above, which stay the default. */
  buyers?: BuyerOption[];
  /** The viewer's household — its members can't be chosen (presents for them are hidden from them). */
  viewerHouseholdId: string | null;
  /** The viewer can't choose themselves either. */
  viewerPersonId: string;
  gift?: {
    id: string;
    description: string;
    costCents: number;
    note: string | null;
    recipientIds: string[];
  };
  /** New presents only: unbought wishlist ideas for people the viewer can buy for. */
  wishes?: WishOption[];
  /** Preselect this idea (from "I've bought this" on the wishlist). */
  initialWishId?: string;
  /** A birthday present: for this one person (no recipient choice), counted towards `year`'s birthday. */
  birthdayFor?: { id: string; name: string };
  /** Where Cancel goes. */
  cancelHref: string;
};

export default function GiftForm({
  households,
  people,
  year,
  buyerId: defaultBuyerId,
  buyerName: defaultBuyerName,
  buyers,
  viewerHouseholdId,
  viewerPersonId,
  gift,
  wishes = [],
  initialWishId,
  birthdayFor,
  cancelHref,
}: Props) {
  const initialWish = wishes.find((w) => w.id === initialWishId);
  const [state, action, pending] = useActionState(saveGift, undefined);
  const [chosenIds, setRecipientIds] = useState<string[]>(
    gift?.recipientIds ?? (initialWish ? [initialWish.personId] : []),
  );
  const [buyerPersonId, setBuyerPersonId] = useState(viewerPersonId);
  const buyer = buyers?.find((b) => b.id === buyerPersonId);
  const onBehalf = buyer !== undefined && buyer.id !== viewerPersonId;
  const buyerId = buyer ? buyer.householdId : defaultBuyerId;
  const buyerName = buyer ? (households.find((h) => h.id === buyer.householdId)?.name ?? buyer.name) : defaultBuyerName;
  // Switching the buyer drops anyone they can't buy for (themselves or their household).
  const boughtByOwn = (id: string) =>
    buyer !== undefined &&
    (id === buyer.id || (buyerId !== null && people.find((p) => p.id === id)?.householdId === buyerId));
  const recipientIds = birthdayFor ? [birthdayFor.id] : chosenIds.filter((id) => !boughtByOwn(id));
  const [cost, setCost] = useState(gift ? (gift.costCents / 100).toFixed(2) : "");
  // All fields are controlled so they survive React's form reset when the server returns an error.
  const [description, setDescription] = useState(
    gift?.description ?? (initialWish ? wishPrefill(initialWish).description : ""),
  );
  const [note, setNote] = useState(gift?.note ?? (initialWish ? wishPrefill(initialWish).note : ""));
  const [wishId, setWishId] = useState(initialWish?.id ?? "");

  // Only ideas for the people ticked; a chosen idea drops away if its person is unticked.
  const availableWishes = wishes.filter((w) => recipientIds.includes(w.personId));
  const chosenWish = availableWishes.find((w) => w.id === wishId);

  function chooseWish(id: string) {
    const prev = chosenWish ? wishPrefill(chosenWish) : null;
    const next = availableWishes.find((w) => w.id === id);
    setWishId(next?.id ?? "");
    if (next) {
      const fill = wishPrefill(next);
      setDescription(fill.description);
      setNote(fill.note);
    } else if (prev) {
      // Back to "something else": clear what the idea filled in, unless it's been edited since.
      if (description === prev.description) setDescription("");
      if (note === prev.note) setNote("");
    }
  }

  const peopleById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const groups = [
    ...households.map((h) => ({ id: h.id, label: h.name, members: people.filter((p) => p.householdId === h.id) })),
    { id: "shared", label: "Everyone shares", members: people.filter((p) => p.householdId === null) },
  ].filter((g) => g.members.length > 0);

  function toggle(id: string) {
    setRecipientIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  const costCents = parseDollars(cost);
  const notSplit = buyerId === null;
  const preview =
    !notSplit && costCents && recipientIds.length > 0
      ? giftShares({ costCents, recipientIds }, households, peopleById)
      : null;

  return (
    <form
      // Submitted via onSubmit (not the action prop) so React doesn't reset the fields when the server returns an error.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="space-y-8"
    >
      {gift && <input type="hidden" name="id" value={gift.id} />}
      <input type="hidden" name="year" value={year} />
      {birthdayFor && (
        <>
          <input type="hidden" name="occasion" value="BIRTHDAY" />
          <input type="hidden" name="recipientIds" value={birthdayFor.id} />
        </>
      )}
      {chosenWish && <input type="hidden" name="wishlistItemId" value={chosenWish.id} />}

      {buyers ? (
        <div>
          <label htmlFor="buyer" className="block font-semibold">
            Who bought it?
          </label>
          <p id="buyer-help" className="mt-1 text-sm text-muted">
            As admin you can add a present for someone else. It&apos;s saved as if they added it, so they can edit it too.
          </p>
          <select
            id="buyer"
            name="buyerPersonId"
            value={buyerPersonId}
            onChange={(e) => setBuyerPersonId(e.target.value)}
            aria-describedby="buyer-help"
            className="input mt-2"
          >
            {buyers.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
                {b.id === viewerPersonId ? " (you)" : ""}
              </option>
            ))}
          </select>
          <p className="mt-2 text-sm">
            <span className="font-semibold">Bought by:</span> {buyerName}
            {notSplit && <span className="text-muted"> (not shared)</span>}
          </p>
        </div>
      ) : (
        <p>
          <span className="font-semibold">Bought by:</span> {buyerName}
          {notSplit && <span className="text-muted"> (not shared)</span>}
        </p>
      )}

      {birthdayFor ? (
        <p>
          <span className="font-semibold">For:</span> {birthdayFor.name}&apos;s birthday {year}
        </p>
      ) : (
        <fieldset>
          <legend className="font-semibold">Who is it for?</legend>
          <p className="mt-1 text-sm text-muted">
            Tick more than one for a joint present{notSplit ? "" : " — the cost is split between them"}.{" "}
            {viewerHouseholdId ? "You and your own household are" : "You are"} greyed out — presents for{" "}
            {viewerHouseholdId ? "them" : "you"} are kept hidden from you.
            {onBehalf && ` ${buyerName} can't be chosen either, as the buyer.`}
          </p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {groups.map((g) => {
              const own = g.id === buyerId || g.id === viewerHouseholdId;
              return (
                <div key={g.id} className={`card p-4 ${own ? "opacity-50" : ""}`}>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                    {g.label}
                    {g.id === viewerHouseholdId ? " (your household)" : g.id === buyerId ? " (bought by them)" : ""}
                  </p>
                  <ul className="space-y-1.5">
                    {g.members.map((p) => {
                      const disabled = own || p.id === viewerPersonId || p.id === buyer?.id;
                      return (
                        <li key={p.id} className={!own && disabled ? "opacity-50" : ""}>
                          <label
                            className={`flex items-center gap-2 ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`}
                          >
                            <input
                              type="checkbox"
                              name="recipientIds"
                              value={p.id}
                              checked={recipientIds.includes(p.id)}
                              onChange={() => toggle(p.id)}
                              disabled={disabled}
                              className="size-4 accent-[var(--primary)]"
                            />
                            {p.name}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </fieldset>
      )}

      {!gift && availableWishes.length > 0 && (
        <div>
          <label htmlFor="wish" className="block font-semibold">
            From their wishlist
          </label>
          <p className="mt-1 text-sm text-muted">
            Pick an idea and it comes off the wishlist for everyone except the person it&apos;s for.
          </p>
          <select
            id="wish"
            value={chosenWish?.id ?? ""}
            onChange={(e) => chooseWish(e.target.value)}
            className="input mt-2"
          >
            <option value="">Something else (type it in below)</option>
            {availableWishes.map((w) => (
              <option key={w.id} value={w.id}>
                {`${recipientIds.length > 1 ? `${peopleById.get(w.personId)?.name}: ` : ""}${wishLabel(w)}`}
              </option>
            ))}
          </select>
          {chosenWish?.url && (
            <a
              href={chosenWish.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-block text-sm text-primary underline"
            >
              Open the link ↗
            </a>
          )}
        </div>
      )}

      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="description" className="block font-semibold">
            What is it?
          </label>
          <input
            id="description"
            name="description"
            required
            maxLength={200}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. Book voucher"
            className="input mt-2"
          />
        </div>
        <div>
          <label htmlFor="cost" className="block font-semibold">
            Cost ($)
          </label>
          <input
            id="cost"
            name="cost"
            required
            inputMode="decimal"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            placeholder="0.00"
            className="input mt-2"
          />
        </div>
      </div>

      <div>
        <label htmlFor="note" className="block font-semibold">
          Note <span className="font-normal text-muted">(optional)</span>
        </label>
        <input
          id="note"
          name="note"
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="input mt-2"
        />
      </div>

      <div className="card p-5" aria-live="polite">
        <p className="font-semibold">How this is shared</p>
        {notSplit ? (
          <p className="mt-2 text-sm text-muted">
            Not shared — this one is paid for by {buyerName}. It&apos;s listed so nobody buys the same thing.
          </p>
        ) : preview ? (
          <ul className="mt-2 space-y-1 text-sm">
            {households.map((h) => (
              <li key={h.id} className="flex justify-between">
                <span>{h.name}</span>
                <span className="tabular-nums">{formatMoney(Math.round(preview.get(h.id) ?? 0))}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted">Choose who it&apos;s for and enter a cost to see the split.</p>
        )}
      </div>

      {state?.error && (
        <p role="alert" className="font-medium text-primary">
          {state.error}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Saving…" : gift ? "Save changes" : "Add present"}
        </button>
        <Link href={cancelHref} className="btn-secondary">
          Cancel
        </Link>
      </div>
    </form>
  );
}
