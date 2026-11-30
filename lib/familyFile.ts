// Reads data/family.json (gitignored — real names). Used by the seed and by pages that show
// family-specific text (e.g. spending limits) so no names live in the code.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

/** "MM-DD" for a real calendar date (29 February allowed). */
function isMonthDay(value: string): boolean {
  const m = /^(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const month = Number(m[1]);
  const day = Number(m[2]);
  // 2024 is a leap year, so 02-29 passes.
  return month >= 1 && month <= 12 && day >= 1 && day <= new Date(2024, month, 0).getDate();
}

export const FamilySchema = z.object({
  households: z
    .array(
      z.object({
        name: z.string().min(1),
        adults: z.array(z.string().min(1)).min(1),
        kids: z.array(z.string().min(1)).default([]),
      }),
    )
    .min(2),
  /** Recipients shared by every household (no household of their own), e.g. grandparents. */
  shared: z.array(z.string().min(1)).default([]),
  /** Shared recipients from earlier years who aren't bought for any more (kept for past years). */
  pastShared: z.array(z.string().min(1)).default([]),
  /** Shared recipients who can sign in: they add presents they pay for themselves (never split)
   *  so nobody buys the same thing twice, and see the present list but not the balances. */
  sharedLogins: z.array(z.string().min(1)).default([]),
  /** Adults who can edit or delete any present they can see. */
  admins: z.array(z.string().min(1)).default([]),
  /** Birthdays as "MM-DD" by name (no year, so no ages). People without one show as "not set yet". */
  birthdays: z
    .record(
      z.string().min(1),
      z.string().refine(isMonthDay, 'Birthdays must be "MM-DD", e.g. "01-15"'),
    )
    .default({}),
  /** Left out of the Birthdays section altogether (e.g. a shared recipient who is a couple or a group). */
  noBirthdays: z.array(z.string().min(1)).default([]),
  /** Shown on the Guide page. */
  spendingLimits: z.array(z.object({ who: z.string().min(1), amount: z.number().positive() })).default([]),
});

export type Family = z.infer<typeof FamilySchema>;

/** data/family.json relative to the app root (PM2 and npm scripts run from there). */
export const FAMILY_FILE = join(process.cwd(), "data", "family.json");

export function readFamilyFile(): Family | null {
  if (!existsSync(FAMILY_FILE)) return null;
  return FamilySchema.parse(JSON.parse(readFileSync(FAMILY_FILE, "utf8")));
}
