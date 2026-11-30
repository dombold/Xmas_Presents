export const site = {
  name: "Family Presents",
  description: "Track the family's Christmas and birthday presents and share the costs fairly between households.",
  christmasDate: "2026-12-25",
};

export type NavLink = { href: string; label: string };
export type Section = "home" | "christmas" | "birthdays";

export const christmasNav: NavLink[] = [
  { href: "/christmas", label: "Presents" },
  { href: "/presents/new", label: "Add a Present" },
  { href: "/wishlist", label: "Wishlist" },
  { href: "/how-it-works", label: "Guide" },
];

export const birthdayNav: NavLink[] = [
  { href: "/birthdays", label: "Birthdays" },
  { href: "/birthdays/wishlist", label: "Wishlist" },
  { href: "/how-it-works#birthdays", label: "Guide" },
];

export const sections: { id: Exclude<Section, "home">; href: string; label: string; nav: NavLink[] }[] = [
  { id: "christmas", href: "/christmas", label: "🎄 Christmas", nav: christmasNav },
  { id: "birthdays", href: "/birthdays", label: "🎂 Birthdays", nav: birthdayNav },
];
