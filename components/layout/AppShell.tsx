"use client";
import { Brain, ClipboardCheck, LayoutDashboard, MessageSquareText, Moon, Network, Play, RotateCcw, ScrollText, Sun, Truck, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast, Toaster } from "sonner";
import { AskPanel } from "@/components/ask/AskPanel";
import { DemoOverlay } from "@/components/demo/DemoOverlay";
import { SimulatedBanner } from "@/components/shared/SimulatedBanner";
import { TraceDrawer } from "@/components/trace/TraceDrawer";
import { Button, Sheet } from "@/components/ui";
import { switchRole } from "@/lib/actions";
import { config } from "@/lib/config";
import { t } from "@/lib/i18n/en";
import { roleLabel, visibleTo } from "@/lib/permissions";
import { bootstrap, resetDemo } from "@/lib/session";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useSession } from "@/lib/store/session";
import type { Role } from "@/lib/tools/types";
import { DEMO_NOW, formatLongDate, formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const role = useSession((s) => s.role);
  const askOpen = useSession((s) => s.askOpen);
  const setAskOpen = useSession((s) => s.setAskOpen);
  const demoStep = useSession((s) => s.demoStep);
  const pendingCount = useApprovalsStore((s) => visibleTo(role, s.approvals.filter((a) => a.status === "pending")).length);
  const [bootError, setBootError] = useState<Error | null>(null);
  const [dark, setDark] = useState(false);
  useEffect(() => { bootstrap().catch(setBootError); }, []);
  useEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);
  if (bootError) throw bootError; // e.g. ADAPTER=live: fail loudly

  const ceo = role === "ceo";
  const nav = [
    { href: "/", label: ceo ? t.nav.brief : t.nav.briefVp, Icon: LayoutDashboard, show: true },
    { href: "/directors", label: t.nav.directors, Icon: Users, show: ceo },
    { href: "/directors/operations", label: t.nav.operations, Icon: Truck, show: true, indent: ceo },
    { href: "/systems", label: t.nav.systems, Icon: Network, show: true },
    { href: "/approvals", label: t.nav.approvals, Icon: ClipboardCheck, show: true, count: pendingCount },
    { href: "/audit", label: t.nav.audit, Icon: ScrollText, show: ceo },
    { href: "/ask", label: t.nav.ask, Icon: MessageSquareText, show: true },
  ].filter((n) => n.show);
  const active = (href: string) => (href === "/" ? pathname === "/" : href === "/directors" ? pathname === "/directors" || (pathname.startsWith("/directors/") && pathname !== "/directors/operations") : pathname.startsWith(href));
  const onRole = (r: Role) => { switchRole(r); toast(`Viewing as ${roleLabel(r)}.`); };
  const onReset = async () => { await resetDemo(); router.push("/"); toast("Demo reset. Seeded approvals restored. Viewing as CEO."); };

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <SimulatedBanner />
      <div className="flex min-h-0 flex-1">
        <aside className="flex w-52 shrink-0 flex-col border-r border-line bg-panel">
          <div className="flex items-center gap-2 border-b border-line px-4 py-3.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-accent-ink"><Brain aria-hidden className="h-4.5 w-4.5" /></div>
            <div className="min-w-0 leading-tight">
              <div className="truncate text-sm font-semibold text-ink">Transportation Brain</div>
              <div className="truncate text-[11px] text-muted">Prototype</div>
            </div>
          </div>
          <nav aria-label="Main" className="flex-1 space-y-0.5 p-2">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} aria-current={active(n.href) ? "page" : undefined} data-testid={`nav-${n.href === "/" ? "home" : n.href.slice(1).replace("/", "-")}`}
                className={cn("flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium", n.indent && "ml-4", active(n.href) ? "bg-accent-soft text-accent" : "text-ink-2 hover:bg-panel-2")}>
                <n.Icon aria-hidden className="h-4 w-4 shrink-0" /><span className="flex-1 truncate">{n.label}</span>
                {n.count ? <span data-testid="nav-approvals-count" className="rounded-full bg-accent px-1.5 text-[10px] font-bold text-accent-ink">{n.count}</span> : null}
              </Link>
            ))}
          </nav>
          <div className="border-t border-line p-3 text-[11px] leading-snug text-muted">
            One brain, {config.directors.length} directors, {config.systems.filter((s) => s.access !== "not_connected").length} systems read. Nothing here is live.
          </div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-panel px-5">
            <div className="min-w-0">
              <div data-testid="company-name" className="truncate text-sm font-semibold text-ink">{config.company.name}</div>
              <div className="truncate text-[11px] text-muted">{formatLongDate(DEMO_NOW)} · {formatTime(DEMO_NOW)} Eastern · demo clock</div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-muted">
                <span className="hidden lg:inline">Viewing as</span>
                <select data-testid="role-switcher" aria-label="Role" value={role} onChange={(e) => onRole(e.target.value as Role)}
                  className="h-9 rounded-md border border-line-strong bg-panel px-2 text-sm font-medium text-ink">
                  {(Object.keys(config.roles) as Role[]).map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
                </select>
              </label>
              <Button onClick={() => setAskOpen(true)} data-testid="ask-open"><MessageSquareText aria-hidden className="h-4 w-4" /><span className="hidden xl:inline">Ask</span></Button>
              <Button variant="primary" data-testid="demo-start" disabled={demoStep !== null} onClick={() => useSession.getState().setDemoStep(0)}><Play aria-hidden className="h-4 w-4" />{t.demo.start}</Button>
              <Button data-testid="demo-reset" onClick={onReset} title="Restore seeded approvals, clear session events, return to CEO"><RotateCcw aria-hidden className="h-4 w-4" /><span className="hidden xl:inline">{t.demo.reset}</span></Button>
              <Button variant="ghost" onClick={() => setDark(!dark)} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}>{dark ? <Sun aria-hidden className="h-4 w-4" /> : <Moon aria-hidden className="h-4 w-4" />}</Button>
            </div>
          </header>
          <main id="main" className="min-h-0 flex-1 overflow-y-auto">{children}</main>
        </div>
      </div>
      <TraceDrawer />
      <Sheet open={askOpen} onOpenChange={setAskOpen} title="Ask the Brain" description="Scripted answers from simulated data. Every answer shows its work." testId="ask-sheet">
        <AskPanel compact onNavigate={() => setAskOpen(false)} />
      </Sheet>
      <DemoOverlay />
      <Toaster position="top-center" toastOptions={{ style: { background: "var(--panel)", color: "var(--ink)", border: "1px solid var(--line-strong)" } }} />
    </div>
  );
}

export function Page({ title, sub, right, children }: { title: string; sub?: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[1320px] px-6 py-5">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
          {sub && <p className="mt-0.5 text-sm text-muted">{sub}</p>}
        </div>
        {right}
      </div>
      {children}
    </div>
  );
}

export function RoleNotAllowed({ what }: { what: string }) {
  const role = useSession((s) => s.role);
  return (
    <Page title={what}>
      <div data-testid="role-blocked" className="max-w-xl rounded-xl border border-line-strong bg-panel p-5 text-sm text-ink-2">
        <div className="font-semibold text-ink">Not available for your role</div>
        <p className="mt-1.5">{what} is not part of the {roleLabel(role)} view. The owner (CEO role) can see it and can decide who else should.</p>
        <Link href="/" className="mt-3 inline-block font-medium text-accent hover:underline">Back to your brief</Link>
      </div>
    </Page>
  );
}
