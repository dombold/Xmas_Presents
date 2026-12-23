// Pure permission rules, shared by pages and server actions.

export type Viewer = { personId: string; householdId: string | null; isAdmin: boolean };

/** The person who added a present can change it; so can an admin. */
export function canEditGift(gift: { enteredById: string | null }, viewer: Viewer): boolean {
  return viewer.isAdmin || (gift.enteredById !== null && gift.enteredById === viewer.personId);
}

/** People a present can be recorded as bought by: everyone current who can sign in. */
export function canBeBuyer(person: { canLogin: boolean; retired: boolean }): boolean {
  return person.canLogin && !person.retired;
}

/** Your own presents, or, for an admin, a present added on someone else's behalf. */
export function canAddGiftFor(buyerPersonId: string, viewer: Viewer): boolean {
  return viewer.isAdmin || buyerPersonId === viewer.personId;
}

export type WishRef = {
  personId: string;
  addedById: string | null;
  /** The year of the present recorded from this idea, or null if nobody has bought it yet. */
  claimedYear: number | null;
};

/** Bought ideas vanish for everyone except the person they're for (so it stays a surprise),
 *  and drop off their list too once that occasion has passed. `isOver(year)` says whether the
 *  occasion in that year is over: that Christmas (`christmasOver`), or their birthday. */
export function isWishVisible(wish: WishRef, viewer: Viewer, isOver: (year: number) => boolean): boolean {
  if (wish.claimedYear === null) return true;
  return wish.personId === viewer.personId && !isOver(wish.claimedYear);
}

/** For isWishVisible on Christmas ideas: a Christmas is "over" once its year has ended. */
export function christmasOver(thisYear: number) {
  return (year: number) => year < thisYear;
}

/** Whoever added an idea, the person it's for, or an admin can delete it. */
export function canDeleteWish(wish: WishRef, viewer: Viewer): boolean {
  return viewer.isAdmin || wish.personId === viewer.personId || (wish.addedById !== null && wish.addedById === viewer.personId);
}

/** Only http(s) links are allowed (no javascript: etc.). Returns the normalised URL or null. */
export function safeUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** A short label for a link: its host without "www.". */
export function linkLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
