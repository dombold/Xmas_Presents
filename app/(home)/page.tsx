import { Suspense } from "react";
import Link from "next/link";
import DaysUntil from "@/components/DaysUntil";
import Snowfall from "@/components/Snowfall";
import Sparkles from "@/components/Sparkles";
import { requireSession } from "@/lib/session";
import { loadFamily } from "@/lib/queries";

export default function Home() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">What are we buying for?</h1>
      <p className="mt-2 text-muted">Choose Christmas or birthdays. Costs are shared between households either way.</p>
      <Suspense fallback={<div className="mt-8 grid min-h-64 gap-6 sm:grid-cols-2" />}>
        <Choices />
      </Suspense>
    </div>
  );
}

async function Choices() {
  await requireSession();
  const { people } = await loadFamily();
  const birthdayPeople = people
    .filter((p) => p.inBirthdays)
    .map((p) => ({ name: p.name, birthdayMonth: p.birthdayMonth, birthdayDay: p.birthdayDay }));

  return (
    <div className="mt-8 grid gap-6 sm:grid-cols-2">
      <Link
        href="/christmas"
        className="group relative block overflow-hidden rounded-2xl bg-[#1f6b45] p-8 text-white shadow-[0_18px_40px_-20px_rgb(31_107_69/0.8)] transition-transform duration-200 hover:-translate-y-1 active:translate-y-0 focus-visible:outline-[#c99a2e]"
      >
        <Snowfall />
        <span className="relative block">
          <span aria-hidden className="block text-5xl">
            🎄
          </span>
          <span className="mt-4 block text-2xl font-bold">Christmas Presents</span>
          <span className="mt-1 block text-white/85">Presents, balances and the Christmas wishlist.</span>
          <span className="mt-6 block font-semibold text-[#f3d27a]">
            <DaysUntil to="christmas" />
          </span>
          <span className="mt-4 inline-flex items-center gap-1 rounded-full bg-[#b3202a] px-5 py-2.5 font-semibold">
            Open Christmas <span aria-hidden className="transition-transform duration-200 group-hover:translate-x-1">→</span>
          </span>
        </span>
      </Link>

      <Link
        href="/birthdays"
        className="group relative block overflow-hidden rounded-2xl bg-[#1b2d5c] p-8 text-white shadow-[0_18px_40px_-20px_rgb(27_45_92/0.85)] transition-transform duration-200 hover:-translate-y-1 active:translate-y-0 focus-visible:outline-[#d4a72c]"
      >
        <Sparkles />
        <span className="relative block">
          <span aria-hidden className="block text-5xl">
            🎂
          </span>
          <span className="mt-4 block text-2xl font-bold">Birthday Presents</span>
          <span className="mt-1 block text-white/85">Birthday presents, costs and wishlists for everyone.</span>
          <span className="mt-6 block font-semibold text-[#d4a72c]">
            <DaysUntil to="birthday" people={birthdayPeople} />
          </span>
          <span className="mt-4 inline-flex items-center gap-1 rounded-full bg-[#2448a8] px-5 py-2.5 font-semibold">
            Open Birthdays <span aria-hidden className="transition-transform duration-200 group-hover:translate-x-1">→</span>
          </span>
        </span>
      </Link>
    </div>
  );
}
