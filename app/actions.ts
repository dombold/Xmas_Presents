"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession, setSessionCookie, type Session } from "@/lib/session";
import { SESSION_COOKIE, familyPinMatches } from "@/lib/sessionToken";
import { PIN_PATTERN, hashPin, verifyPin } from "@/lib/pinHash";
import { allowAttempt, clearFailures, recordFailure } from "@/lib/rateLimit";
import { canAddGiftFor, canBeBuyer, canDeleteWish, canEditGift, christmasOver, isWishVisible, safeUrl } from "@/lib/permissions";
import { loadBirthdayTransfers, loadTransfers } from "@/lib/queries";
import { birthdayPassed } from "@/lib/birthdays";
import { fetchPreviewImage } from "@/lib/linkPreview";
import { invalidRecipientIds, isHiddenFrom, parseDollars } from "@/lib/split";
import { currentYear, now } from "@/lib/years";

const OccasionSchema = z.enum(["CHRISTMAS", "BIRTHDAY"]);

export type FormState = { error?: string } | undefined;

/** Signed in AND has set a personal PIN; otherwise redirects. */
async function requireActionSession(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!session.hasPin) redirect("/pin");
  return session;
}

async function clientIp() {
  // nginx sets X-Real-IP; the first X-Forwarded-For entry can be spoofed by the client.
  return (await headers()).get("x-real-ip") || "local";
}

// ---------- Login / logout ----------

const LoginSchema = z.object({
  personId: z.string().min(1, "Choose your name"),
  pin: z.string().min(1, "Enter your PIN").max(50),
});

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = LoginSchema.safeParse({ personId: formData.get("personId"), pin: formData.get("pin") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const now = Date.now();
  const ipKey = `ip:${await clientIp()}`;
  const personKey = `person:${parsed.data.personId}`;
  if (!allowAttempt(ipKey, now) || !allowAttempt(personKey, now)) {
    return { error: "Too many attempts. Try again in 15 minutes." };
  }

  const person = await prisma.person.findUnique({
    where: { id: parsed.data.personId },
    select: { id: true, canLogin: true, pinHash: true, sessionVersion: true },
  });
  if (!person?.canLogin) return { error: "Choose your name from the list." };

  // Once someone has their own PIN, the family PIN no longer works for them.
  const ok = person.pinHash ? verifyPin(parsed.data.pin, person.pinHash) : familyPinMatches(parsed.data.pin);
  if (!ok) {
    recordFailure(ipKey, now);
    recordFailure(personKey, now);
    return {
      error: person.pinHash
        ? "That PIN isn't right. Use your own PIN, not the family one."
        : "That PIN isn't right.",
    };
  }

  clearFailures(ipKey);
  clearFailures(personKey);
  await setSessionCookie(person.id, person.sessionVersion);
  redirect(person.pinHash ? "/" : "/pin");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

// ---------- Personal PIN ----------

const PinSchema = z
  .object({
    currentPin: z.string().max(50).optional(),
    newPin: z.string().regex(PIN_PATTERN, "Your PIN must be 4 to 8 digits."),
    confirmPin: z.string(),
  })
  .refine((d) => d.newPin === d.confirmPin, { message: "The two PINs don't match." });

export async function setPin(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session) redirect("/login");

  const parsed = PinSchema.safeParse({
    currentPin: formData.get("currentPin") ?? undefined,
    newPin: formData.get("newPin"),
    confirmPin: formData.get("confirmPin"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (familyPinMatches(parsed.data.newPin)) return { error: "Choose a PIN that's different from the family PIN." };

  const person = await prisma.person.findUnique({
    where: { id: session.personId },
    select: { pinHash: true, sessionVersion: true },
  });
  if (!person) redirect("/login");

  // Changing an existing PIN needs the current one.
  if (person.pinHash) {
    const now = Date.now();
    const key = `person:${session.personId}`;
    if (!allowAttempt(key, now)) return { error: "Too many attempts. Try again in 15 minutes." };
    if (!parsed.data.currentPin || !verifyPin(parsed.data.currentPin, person.pinHash)) {
      recordFailure(key, now);
      return { error: "Your current PIN isn't right." };
    }
    clearFailures(key);
  }

  // Bumping the version signs out every other session for this person.
  const updated = await prisma.person.update({
    where: { id: session.personId },
    data: { pinHash: hashPin(parsed.data.newPin), sessionVersion: { increment: 1 } },
    select: { sessionVersion: true },
  });
  await setSessionCookie(session.personId, updated.sessionVersion);
  redirect("/");
}

// ---------- Presents ----------

const GiftSchema = z.object({
  id: z.string().optional(),
  /** New presents only: an edited present keeps its occasion. */
  occasion: OccasionSchema.default("CHRISTMAS"),
  year: z.coerce.number().int().min(2000).max(2100),
  description: z.string().trim().min(1, "Say what the present is").max(200),
  cost: z.string().trim().min(1, "Enter the cost"),
  note: z.string().trim().max(500).optional(),
  recipientIds: z.array(z.string().min(1)).min(1, "Choose who it's for").max(20),
  /** New presents only: who bought it, when an admin adds it on someone else's behalf. */
  buyerPersonId: z.string().min(1).optional(),
  /** New presents only: the wishlist idea it was bought from. */
  wishlistItemId: z.string().min(1).optional(),
});

/** Thrown inside a transaction to roll it back when a wishlist idea was claimed by someone else first. */
class WishTakenError extends Error {}

async function peopleMap(ids: string[]) {
  const people = await prisma.person.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, householdId: true, retired: true, inBirthdays: true },
  });
  return new Map(people.map((p) => [p.id, p]));
}

/** Where a present lives: the Christmas list for its year, or that person's birthday. */
function giftPage(occasion: z.infer<typeof OccasionSchema>, year: number, recipientIds: string[]) {
  return occasion === "BIRTHDAY" && recipientIds[0] ? `/birthdays/${recipientIds[0]}?year=${year}` : `/christmas?year=${year}`;
}

export async function saveGift(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireActionSession();

  const parsed = GiftSchema.safeParse({
    id: formData.get("id") || undefined,
    occasion: formData.get("occasion") || undefined,
    year: formData.get("year"),
    description: formData.get("description"),
    cost: formData.get("cost"),
    note: formData.get("note") || undefined,
    recipientIds: formData.getAll("recipientIds"),
    buyerPersonId: formData.get("buyerPersonId") || undefined,
    wishlistItemId: formData.get("wishlistItemId") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const data = parsed.data;

  const costCents = parseDollars(data.cost);
  if (costCents === null || costCents <= 0) return { error: "Enter the cost as a dollar amount, e.g. 45 or 45.50" };
  if (costCents > 100_000_00) return { error: "That cost looks too high — check the amount." };

  // A new present is bought by your household (or, for a shared person with no household, by you —
  // not split). Only an admin can name someone else, and it's then saved exactly as if that person
  // had added it. An edited present keeps its buyer (so an admin fixing it doesn't move it).
  let buyerId: string | null;
  let buyer = { personId: session.personId, householdId: session.householdId };
  let occasion = data.occasion;
  let existingRecipients: string[] = [];
  if (data.id) {
    const existing = await prisma.gift.findUnique({
      where: { id: data.id },
      select: { buyerId: true, occasion: true, enteredById: true, recipients: { select: { personId: true } } },
    });
    if (!existing) return { error: "That present no longer exists." };
    existingRecipients = existing.recipients.map((r) => r.personId);
    if (isHiddenFrom(existingRecipients, session, await peopleMap(existingRecipients))) {
      return { error: "That present no longer exists." };
    }
    if (!canEditGift(existing, session)) return { error: "Only the person who added this present can change it." };
    buyerId = existing.buyerId;
    occasion = existing.occasion;
  } else {
    const buyerPersonId = data.buyerPersonId ?? session.personId;
    if (!canAddGiftFor(buyerPersonId, session)) return { error: "Only an admin can add presents for someone else." };
    if (buyerPersonId !== session.personId) {
      const person = await prisma.person.findUnique({
        where: { id: buyerPersonId },
        select: { id: true, householdId: true, canLogin: true, retired: true },
      });
      if (!person || !canBeBuyer(person)) return { error: "Choose who bought it from the list." };
      buyer = { personId: person.id, householdId: person.householdId };
    }
    buyerId = buyer.householdId;
  }

  // Cross-check recipient IDs from the form against the database.
  const recipientIds = [...new Set(data.recipientIds)];
  const people = await peopleMap(recipientIds);
  if (people.size !== recipientIds.length) return { error: "Unknown recipient." };
  // Retired recipients can stay on a present that already has them, but can't be added.
  if (recipientIds.some((id) => people.get(id)?.retired && !existingRecipients.includes(id))) {
    return { error: "Unknown recipient." };
  }
  // A birthday present is for one person, who must be in the Birthdays section.
  if (occasion === "BIRTHDAY") {
    if (recipientIds.length !== 1) return { error: "A birthday present is for one person." };
    if (!people.get(recipientIds[0])?.inBirthdays && !existingRecipients.includes(recipientIds[0])) {
      return { error: "Unknown recipient." };
    }
  }
  const ownMembers = invalidRecipientIds(buyerId, recipientIds, people);
  if (ownMembers.length > 0) {
    const names = ownMembers.map((id) => people.get(id)?.name).join(", ");
    return { error: `${names} is in the buying household — presents for your own household aren't shared.` };
  }
  if (isHiddenFrom(recipientIds, session, people)) {
    return { error: "You can't add presents for yourself or your own household." };
  }
  // A shared person has no household for the check above to catch, so check them directly.
  if (!data.id && recipientIds.includes(buyer.personId)) {
    return { error: "Whoever bought the present can't also be who it's for." };
  }

  const fields = { occasion, year: data.year, buyerId, description: data.description, costCents, note: data.note ?? null };

  if (data.id) {
    await prisma.$transaction([
      prisma.giftRecipient.deleteMany({ where: { giftId: data.id } }),
      prisma.gift.update({
        where: { id: data.id },
        data: { ...fields, recipients: { create: recipientIds.map((personId) => ({ personId })) } },
      }),
      // If the person a wishlist idea was for is no longer on this present, the idea goes back on their list.
      prisma.wishlistItem.updateMany({
        where: { claimedGiftId: data.id, personId: { notIn: recipientIds } },
        data: { claimedGiftId: null },
      }),
    ]);
  } else {
    try {
      await prisma.$transaction(async (tx) => {
        const gift = await tx.gift.create({
          data: {
            ...fields,
            enteredById: buyer.personId,
            recipients: { create: recipientIds.map((personId) => ({ personId })) },
          },
          select: { id: true },
        });
        if (data.wishlistItemId) {
          // Only claims an idea that's still unbought and is for one of this present's recipients.
          const claimed = await tx.wishlistItem.updateMany({
            where: { id: data.wishlistItemId, occasion, claimedGiftId: null, personId: { in: recipientIds } },
            data: { claimedGiftId: gift.id },
          });
          if (claimed.count === 0) throw new WishTakenError();
        }
      });
    } catch (e) {
      if (e instanceof WishTakenError) {
        return { error: "Someone has just bought that wishlist idea — choose another or type your own." };
      }
      throw e;
    }
  }

  revalidatePath("/", "layout");
  redirect(giftPage(occasion, data.year, recipientIds));
}

export async function deleteGift(formData: FormData) {
  const session = await requireActionSession();
  const id = z.string().min(1).parse(formData.get("id"));
  const gift = await prisma.gift.findUnique({
    where: { id },
    select: { year: true, occasion: true, enteredById: true, recipients: { select: { personId: true } } },
  });
  if (gift) {
    const recipientIds = gift.recipients.map((r) => r.personId);
    const hidden = isHiddenFrom(recipientIds, session, await peopleMap(recipientIds));
    if (!hidden && canEditGift(gift, session)) await prisma.gift.delete({ where: { id } });
  }
  revalidatePath("/", "layout");
  redirect(gift ? giftPage(gift.occasion, gift.year, gift.recipients.map((r) => r.personId)) : "/");
}

// ---------- Wishlist ----------

const WishSchema = z.object({
  occasion: OccasionSchema.default("CHRISTMAS"),
  personId: z.string().min(1, "Choose who it's for"),
  text: z.string().trim().max(200, "Keep the idea under 200 characters").optional(),
  url: z.string().trim().max(1000, "That link is too long").optional(),
});

export async function addWish(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireActionSession();
  const parsed = WishSchema.safeParse({
    occasion: formData.get("occasion") || undefined,
    personId: formData.get("personId"),
    text: formData.get("text") || undefined,
    url: formData.get("url") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { occasion, personId, text } = parsed.data;
  if (!text && !parsed.data.url) return { error: "Describe the idea or paste a link (or both)." };

  let url: string | null = null;
  if (parsed.data.url) {
    // Let people paste "example.com/thing" without the https://.
    const raw = /^[a-z][a-z0-9+.-]*:/i.test(parsed.data.url) ? parsed.data.url : `https://${parsed.data.url}`;
    url = safeUrl(raw);
    if (!url) return { error: "That link doesn't look right — paste the full web address." };
  }

  const person = await prisma.person.findUnique({
    where: { id: personId },
    select: { retired: true, inBirthdays: true },
  });
  if (!person || person.retired || (occasion === "BIRTHDAY" && !person.inBirthdays)) {
    return { error: "Choose who it's for from the list." };
  }

  // A picture of the product for the list, if the page has one (a few seconds at most; never fails the add).
  const imageUrl = url ? await fetchPreviewImage(url) : null;
  await prisma.wishlistItem.create({
    data: { occasion, personId, text: text || null, url, imageUrl, addedById: session.personId },
  });
  revalidatePath(occasion === "BIRTHDAY" ? "/birthdays/wishlist" : "/wishlist");
  return undefined;
}

export async function deleteWish(formData: FormData) {
  const session = await requireActionSession();
  const id = z.string().min(1).parse(formData.get("id"));
  const item = await prisma.wishlistItem.findUnique({
    where: { id },
    select: {
      personId: true,
      occasion: true,
      addedById: true,
      claimedGift: { select: { year: true } },
      person: { select: { birthdayMonth: true, birthdayDay: true } },
    },
  });
  if (item) {
    const wish = { ...item, claimedYear: item.claimedGift?.year ?? null };
    const isOver =
      item.occasion === "BIRTHDAY"
        ? (year: number) => birthdayPassed(item.person, year, now())
        : christmasOver(currentYear());
    // The present bought from a claimed idea is left alone.
    if (isWishVisible(wish, session, isOver) && canDeleteWish(wish, session)) {
      await prisma.wishlistItem.delete({ where: { id } });
    }
  }
  revalidatePath(item?.occasion === "BIRTHDAY" ? "/birthdays/wishlist" : "/wishlist");
}

// ---------- Settle up ----------

const SettleSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  fromId: z.string().min(1),
  toId: z.string().min(1),
  settled: z.boolean(),
});

/** The payee (or an admin) ticks a "Settle up" payment as received, or unticks it. */
export async function setSettled(input: z.infer<typeof SettleSchema>): Promise<FormState> {
  const session = await requireActionSession();
  const parsed = SettleSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid request." };
  const { year, fromId, toId, settled } = parsed.data;

  if (session.householdId !== toId && !session.isAdmin) {
    return { error: "Only the household being paid can tick this off." };
  }
  // The payment must be one the presents actually produce right now (never trust the amount from the browser).
  const transfer = (await loadTransfers(year)).find((t) => t.fromId === fromId && t.toId === toId);
  if (!transfer) return { error: "That payment has changed — refresh the page." };

  const key = { year_fromHouseholdId_toHouseholdId: { year, fromHouseholdId: fromId, toHouseholdId: toId } };
  if (settled) {
    const fields = { amountCents: transfer.amountCents, settledById: session.personId, settledAt: new Date() };
    await prisma.settlement.upsert({
      where: key,
      update: fields,
      create: { year, fromHouseholdId: fromId, toHouseholdId: toId, ...fields },
    });
  } else {
    await prisma.settlement.deleteMany({ where: { year, fromHouseholdId: fromId, toHouseholdId: toId } });
  }
  revalidatePath("/christmas");
  return undefined;
}

const BirthdaySettleSchema = SettleSchema.extend({ personId: z.string().min(1) });

/** The same as setSettled, for one person's birthday in one year. */
export async function setBirthdaySettled(input: z.infer<typeof BirthdaySettleSchema>): Promise<FormState> {
  const session = await requireActionSession();
  const parsed = BirthdaySettleSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid request." };
  const { year, personId, fromId, toId, settled } = parsed.data;

  if (session.householdId !== toId && !session.isAdmin) {
    return { error: "Only the household being paid can tick this off." };
  }
  const transfer = (await loadBirthdayTransfers(personId, year)).find((t) => t.fromId === fromId && t.toId === toId);
  if (!transfer) return { error: "That payment has changed — refresh the page." };

  const key = {
    year_personId_fromHouseholdId_toHouseholdId: { year, personId, fromHouseholdId: fromId, toHouseholdId: toId },
  };
  if (settled) {
    const fields = { amountCents: transfer.amountCents, settledById: session.personId, settledAt: new Date() };
    await prisma.birthdaySettlement.upsert({
      where: key,
      update: fields,
      create: { year, personId, fromHouseholdId: fromId, toHouseholdId: toId, ...fields },
    });
  } else {
    await prisma.birthdaySettlement.deleteMany({ where: { year, personId, fromHouseholdId: fromId, toHouseholdId: toId } });
  }
  revalidatePath("/birthdays", "layout");
  return undefined;
}
