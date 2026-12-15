"use client";

import { ClipboardCheck, Ellipsis, LayoutDashboard, Map, MessageSquareText } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const primary = [
  { title: "Brief", href: "/", icon: LayoutDashboard },
  { title: "Fleet", href: "/fleet", icon: Map },
  { title: "Ask", href: "/ask", icon: MessageSquareText },
  { title: "Approvals", href: "/approvals", icon: ClipboardCheck },
];

export function MobileBar({ count, expanded, onMenu }: { count: number; expanded: boolean; onMenu: () => void }) {
  const path = usePathname();
  const more = expanded || !primary.some((item) => item.href === path);
  function itemClass(active: boolean) {
    return cn(
      "flex min-w-0 flex-col items-center justify-center gap-1 text-[10.5px] leading-tight font-medium transition-colors active:bg-panel-2 sm:text-xs",
      active ? "font-semibold text-accent" : "text-muted",
    );
  }
  return (
    <nav
      aria-label="Primary"
      data-testid="phone-tabs"
      className="phone-tabs shrink-0 border-t border-line bg-panel lg:hidden"
    >
      <div className="mx-auto grid h-[61px] max-w-[640px] grid-cols-5">
        {primary.map(({ title, href, icon: Icon }) => {
          const active = path === href && !expanded;
          return (
            <Link
              key={href}
              href={href}
              aria-label={href === "/approvals" && count ? `Approvals, ${count} pending` : undefined}
              aria-current={active ? "page" : undefined}
              className={itemClass(active)}
              onClick={(e) => {
                if (active && !window.location.search && !window.location.hash) {
                  e.preventDefault();
                  document
                    .getElementById("main")
                    ?.scrollTo({
                      top: 0,
                      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
                    });
                }
              }}
            >
              <span className="relative grid h-[26px] place-items-center">
                {href === "/ask" ? (
                  <span className="grid h-[29px] w-[42px] place-items-center rounded-[11px] bg-accent text-accent-ink">
                    <Icon aria-hidden size={20} strokeWidth={2} />
                  </span>
                ) : (
                  <Icon aria-hidden size={22} strokeWidth={active ? 2.2 : 1.8} />
                )}
                {href === "/approvals" && count > 0 && (
                  <span
                    aria-label={count + " pending"}
                    className="absolute -top-1 left-[15px] grid h-[17px] min-w-[17px] place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold text-accent-ink ring-2 ring-panel"
                  >
                    {count}
                  </span>
                )}
              </span>
              {title}
            </Link>
          );
        })}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={expanded}
          className={itemClass(more)}
          onClick={onMenu}
        >
          <span className="grid h-[26px] place-items-center">
            <Ellipsis aria-hidden size={25} strokeWidth={2.3} />
          </span>
          More
        </button>
      </div>
    </nav>
  );
}
