import type { Viewport } from "next";
import SectionShell from "@/components/SectionShell";

export const viewport: Viewport = {
  themeColor: "#1b2d5c",
};

export default function BirthdaysLayout({ children }: LayoutProps<"/birthdays">) {
  return <SectionShell section="birthdays">{children}</SectionShell>;
}
