import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import type { Section } from "@/lib/data";

/** Header, page and footer for one section. The Birthdays section swaps in its own colours
 *  (.theme-birthday in globals.css overrides the design tokens for everything inside). */
export default function SectionShell({ section, children }: { section: Section; children: React.ReactNode }) {
  return (
    <div
      className={`flex min-h-full flex-1 flex-col bg-background text-foreground ${section === "birthdays" ? "theme-birthday" : ""}`}
    >
      <SiteHeader section={section} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
