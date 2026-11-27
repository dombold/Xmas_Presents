// Pure permission rules, shared by pages and server actions.

export type Viewer = { personId: string; householdId: string | null; isAdmin: boolean };

/** The person who added a present can change it; so can an admin. */
export function canEditGift(gift: { enteredById: string | null }, viewer: Viewer): boolean {
  return viewer.isAdmin || (gift.enteredById !== null && gift.enteredById === viewer.personId);
}

export type WishRef = {
  personId: string;
  addedById: string | null;
  /** The year of the present recorded from this idea, or null if nobody has bought it yet. */
  claimedYear: number | null;
};

/** Bought ideas vanish for everyone except the person they're for (so it stays a surprise),
 *  and drop off their list too once that Christmas has passed. */
export function isWishVisible(wish: WishRef, viewer: Viewer, thisYear: number): boolean {
  if (wish.claimedYear === null) return true;
  return wish.personId === viewer.personId && wish.claimedYear >= thisYear;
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
