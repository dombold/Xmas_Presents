import { Suspense } from "react";
import Link from "next/link";
import { sections, site, type Section } from "@/lib/data";
import { getSession } from "@/lib/session";
import { logout } from "@/app/actions";

// Only shown once signed in with a personal PIN.
async function SignedInNav({ section }: { section: Section }) {
  const session = await getSession();
  // No nav until a personal PIN is set (every page would redirect to /pin anyway).
  if (!session?.hasPin) return null;
  const links = sections.find((s) => s.id === section)?.nav ?? [];
  return (
    <>
      <form action={logout} className="flex items-center gap-3 text-sm">
        <span className="text-muted">
          Hi, {session.name}
          {session.isAdmin ? " (admin)" : ""}
        </span>
        <Link href="/pin" className="font-medium hover:text-primary">
          Change PIN
        </Link>
        <button type="submit" className="font-medium hover:text-primary">
          Sign out
        </button>
      </form>
      <div className="flex w-full flex-wrap items-center justify-between gap-x-6 gap-y-3">
        {links.length > 0 && (
          <nav aria-label="Main">
            <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium">
              {links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="hover:text-primary">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {/* Switch between Christmas and Birthdays from anywhere. */}
        <nav aria-label="Sections" className="ml-auto">
          <ul className="flex gap-1 rounded-full border border-border p-1 text-sm font-medium">
            {sections.map((s) => (
              <li key={s.id}>
                <Link
                  href={s.href}
                  aria-current={s.id === section ? "page" : undefined}
                  className={`block rounded-full px-3 py-1 ${
                    s.id === section ? "bg-primary text-primary-foreground" : "hover:text-primary"
                  }`}
                >
                  {s.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </>
  );
}

export default function SiteHeader({ section }: { section: Section }) {
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-4">
        <Link href="/" className="text-xl font-bold text-primary">
          🎁 {site.name}
        </Link>
        <Suspense fallback={null}>
          <SignedInNav section={section} />
        </Suspense>
      </div>
    </header>
  );
}
