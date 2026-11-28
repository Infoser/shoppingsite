"use client";

import Link from "next/link";
import { PackagePlus, LayoutGrid, Inbox, Tag, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { signOut } from "@/lib/actions/auth";

const NAV_LINKS = [
  { href: "/", label: "Browse", icon: LayoutGrid },
  { href: "/inbox", label: "Requests", icon: Inbox },
  { href: "/my-items", label: "My items", icon: Tag },
];

export type HeaderUser = {
  id: string;
  name: string | null;
  email: string;
  avatarUrl: string | null;
  role: "student" | "admin";
} | null;

/**
 * Interactive header. The signed-in state is passed in from the server so the
 * first paint is already correct — no flash of a logged-out header.
 */
export function SiteHeaderNav({ user }: { user: HeaderUser }) {
  const displayName = user?.name ?? null;
  const avatarUrl = user?.avatarUrl ?? null;
  const role = user?.role ?? "student";

  return (
    <header className="sticky top-0 z-40 border-b-2 border-ink/8 bg-paper/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 rounded-lg py-1 pr-2 font-display text-xl font-extrabold tracking-tight text-ink"
        >
          <span
            aria-hidden="true"
            className="grid size-8 place-items-center rounded-lg bg-primary text-on-primary shadow-pop"
          >
            <PackagePlus className="size-4.5" strokeWidth={2.5} />
          </span>
          <span>
            Bit<span className="text-primary">Mart</span>
          </span>
        </Link>

        <nav aria-label="Primary" className="ml-4 hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-pill px-3 py-1.5 text-sm font-semibold text-ink-soft transition-colors hover:bg-ink/6 hover:text-ink"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {user ? (
            <>
              <Button asChild size="sm" className="hidden sm:inline-flex">
                <Link href="/items/new">
                  <PackagePlus />
                  Sell an item
                </Link>
              </Button>

              <div className="hidden items-center gap-2 md:flex">
                <Avatar name={displayName} src={avatarUrl} />
                <div className="leading-tight">
                  <p className="max-w-[10rem] truncate text-sm font-semibold text-ink">
                    {displayName ?? "Student"}
                  </p>
                  {role === "admin" ? (
                    <p className="text-xs font-semibold text-accent">Admin</p>
                  ) : null}
                </div>
              </div>

              {role === "admin" ? (
                <Button asChild variant="ghost" size="sm" className="hidden md:inline-flex">
                  <Link href="/admin/reports">Reports</Link>
                </Button>
              ) : null}

              <form action={signOut} className="hidden md:block">
                <Button type="submit" variant="ghost" size="icon" aria-label="Sign out">
                  <LogOut />
                </Button>
              </form>
            </>
          ) : (
            <Button asChild size="sm">
              <Link href="/login">Sign in with Google</Link>
            </Button>
          )}

          <MobileMenu user={user} />
        </div>
      </div>
    </header>
  );
}

function MobileMenu({ user }: { user: HeaderUser }) {
  const displayName = user?.name ?? null;
  const avatarUrl = user?.avatarUrl ?? null;
  const role = user?.role ?? "student";

  return (
    <details className="group relative md:hidden">
      <summary
        aria-label="Open menu"
        className="grid size-10 cursor-pointer list-none place-items-center rounded-lg text-ink transition-colors hover:bg-ink/6 [&::-webkit-details-marker]:hidden"
      >
        <MenuIcon />
      </summary>

      <nav
        aria-label="Mobile"
        className="absolute right-0 z-50 mt-2 w-56 rounded-card border-2 border-ink/12 bg-paper-raised p-2 shadow-pop-lg"
      >
        <ul className="flex flex-col gap-1">
          {NAV_LINKS.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-soft hover:bg-ink/6 hover:text-ink"
              >
                <link.icon className="size-4" />
                {link.label}
              </Link>
            </li>
          ))}

          {user ? (
            <>
              <li>
                <Link
                  href="/items/new"
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-soft hover:bg-ink/6 hover:text-ink"
                >
                  <PackagePlus className="size-4" />
                  Sell an item
                </Link>
              </li>
              {role === "admin" ? (
                <li>
                  <Link
                    href="/admin/reports"
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-soft hover:bg-ink/6 hover:text-ink"
                  >
                    Reports
                  </Link>
                </li>
              ) : null}
              <li className="mt-1 border-t border-ink/8 pt-1">
                <div className="flex items-center gap-2.5 px-3 py-2">
                  <Avatar name={displayName} src={avatarUrl} className="size-7" />
                  <span className="truncate text-sm font-semibold text-ink">
                    {displayName ?? "Student"}
                  </span>
                </div>
                <form action={signOut}>
                  <button
                    type="submit"
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-ink-soft hover:bg-ink/6 hover:text-ink"
                  >
                    <LogOut className="size-4" />
                    Sign out
                  </button>
                </form>
              </li>
            </>
          ) : (
            <li className="mt-1 border-t border-ink/8 pt-1">
              <Link
                href="/login"
                className="flex items-center gap-2.5 rounded-xl bg-primary px-3 py-2.5 text-sm font-semibold text-on-primary"
              >
                Sign in with Google
              </Link>
            </li>
          )}
        </ul>
      </nav>
    </details>
  );
}

function MenuIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    >
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}
