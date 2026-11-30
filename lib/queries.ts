import "server-only";
import { prisma } from "@/lib/prisma";
import { settleUp, summarise } from "@/lib/split";
import type { Occasion } from "@/app/generated/prisma/client";

export type { Occasion };

export async function loadFamily() {
  const [households, people] = await Promise.all([
    prisma.household.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    prisma.person.findMany({
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        name: true,
        householdId: true,
        canLogin: true,
        retired: true,
        inBirthdays: true,
        birthdayMonth: true,
        birthdayDay: true,
      },
    }),
  ]);
  return { households, people };
}

const giftSelect = {
  id: true,
  buyerId: true,
  description: true,
  costCents: true,
  note: true,
  enteredById: true,
  enteredBy: { select: { name: true } },
  recipients: { select: { personId: true } },
} as const;

/** A year's Christmas presents (never birthday ones). */
export async function loadGifts(year: number) {
  const gifts = await prisma.gift.findMany({
    where: { occasion: "CHRISTMAS", year },
    orderBy: { createdAt: "asc" },
    select: giftSelect,
  });
  return gifts.map(({ recipients, ...g }) => ({ ...g, recipientIds: recipients.map((r) => r.personId) }));
}

/** Payments ticked as received for a year, keyed "fromId:toId" → amount ticked. */
export async function loadSettlements(year: number) {
  const rows = await prisma.settlement.findMany({
    where: { year },
    select: { fromHouseholdId: true, toHouseholdId: true, amountCents: true },
  });
  return new Map(rows.map((r) => [`${r.fromHouseholdId}:${r.toHouseholdId}`, r.amountCents]));
}

/** The year's "Settle up" payments, worked out from its presents. */
export async function loadTransfers(year: number) {
  const [{ households, people }, gifts] = await Promise.all([loadFamily(), loadGifts(year)]);
  return settleUp(summarise(gifts, households, people));
}

/** Every wishlist idea for one person and occasion; filter with isWishVisible before showing any. */
export async function loadWishlist(personId: string, occasion: Occasion) {
  const items = await prisma.wishlistItem.findMany({
    where: { personId, occasion },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      personId: true,
      text: true,
      url: true,
      imageUrl: true,
      addedById: true,
      addedBy: { select: { name: true } },
      claimedGift: { select: { year: true } },
    },
  });
  return items.map(({ claimedGift, ...w }) => ({ ...w, claimedYear: claimedGift?.year ?? null }));
}

/** Ideas nobody has bought yet, for the given people (the Add a Present dropdown). */
export async function loadClaimableWishes(personIds: string[], occasion: Occasion) {
  return prisma.wishlistItem.findMany({
    where: { personId: { in: personIds }, occasion, claimedGiftId: null },
    orderBy: { createdAt: "asc" },
    select: { id: true, personId: true, text: true, url: true },
  });
}

export type LoadedGift = Awaited<ReturnType<typeof loadGifts>>[number];

/** Years that have Christmas presents, plus the current year, newest first. */
export async function loadYears(currentYear: number) {
  const rows = await prisma.gift.findMany({ where: { occasion: "CHRISTMAS" }, distinct: ["year"], select: { year: true } });
  return [...new Set([currentYear, ...rows.map((r) => r.year)])].sort((a, b) => b - a);
}

// ---------- Birthdays ----------

/** Presents for one person's birthday in one year. */
export async function loadBirthdayGifts(personId: string, year: number) {
  const gifts = await prisma.gift.findMany({
    where: { occasion: "BIRTHDAY", year, recipients: { some: { personId } } },
    orderBy: { createdAt: "asc" },
    select: giftSelect,
  });
  return gifts.map(({ recipients, ...g }) => ({ ...g, recipientIds: recipients.map((r) => r.personId) }));
}

/** Every birthday present, as (person, year, buyer, cost) — for the overview's ticks and unsettled flags. */
export async function loadAllBirthdayGifts() {
  const gifts = await prisma.gift.findMany({
    where: { occasion: "BIRTHDAY" },
    select: { year: true, buyerId: true, costCents: true, recipients: { select: { personId: true } } },
  });
  return gifts.map(({ recipients, ...g }) => ({ ...g, recipientIds: recipients.map((r) => r.personId) }));
}

/** Years with birthday presents for this person, newest first. */
export async function loadBirthdayGiftYears(personId: string) {
  const rows = await prisma.gift.findMany({
    where: { occasion: "BIRTHDAY", recipients: { some: { personId } } },
    distinct: ["year"],
    select: { year: true },
  });
  return rows.map((r) => r.year);
}

/** Birthday payments ticked as received, keyed "year:personId:fromId:toId" → amount ticked. */
export async function loadBirthdaySettlements(personId?: string, year?: number) {
  const rows = await prisma.birthdaySettlement.findMany({
    where: { personId, year },
    select: { year: true, personId: true, fromHouseholdId: true, toHouseholdId: true, amountCents: true },
  });
  return new Map(
    rows.map((r) => [birthdaySettlementKey(r.year, r.personId, r.fromHouseholdId, r.toHouseholdId), r.amountCents]),
  );
}

export function birthdaySettlementKey(year: number, personId: string, fromId: string, toId: string) {
  return `${year}:${personId}:${fromId}:${toId}`;
}

/** One birthday's "Settle up" payments, worked out from its presents. */
export async function loadBirthdayTransfers(personId: string, year: number) {
  const [{ households, people }, gifts] = await Promise.all([loadFamily(), loadBirthdayGifts(personId, year)]);
  return settleUp(summarise(gifts, households, people));
}
