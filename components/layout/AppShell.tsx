"use client";
import {
  CalendarCheck,
  ArrowUpRight,
  ChartNoAxesCombined,
  ChevronDown,
  CircleDollarSign,
  ClipboardCheck,
  Container,
  LayoutDashboard,
  Map,
  ChevronRight,
  MessagesSquare,
  Moon,
  Network,
  Play,
  RotateCcw,
  ScrollText,
  ShieldCheck,
  Search,
  Settings,
  Sun,
  Truck,
  Users,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast, Toaster } from "sonner";
import { AskPanel } from "@/components/ask/AskPanel";
import { TruckingMark } from "./TruckingMark";
import { MobileBar } from "./MobileBar";
import { usePhoneViewport } from "./usePhoneViewport";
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
import { cn } from "@/lib/utils";

function Brand() {
  return (
    <Link
      href="/"
      aria-label="TruckingOS home"
      className="flex items-center gap-1.5 text-[17px] lg:gap-2 lg:text-xl font-bold tracking-[-.055em]"
    >
      <TruckingMark className="size-[26px] text-accent lg:size-8" />
      <span>
        Trucking<span className="text-accent">OS</span>
      </span>
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  usePhoneViewport();
  const pathname = usePathname();
  const router = useRouter();
  const role = useSession((s) => s.role);
  const askOpen = useSession((s) => s.askOpen);
  const setAskOpen = useSession((s) => s.setAskOpen);
  const demoStep = useSession((s) => s.demoStep);
  const pendingCount = useApprovalsStore(
    (s) =>
      visibleTo(
        role,
        s.approvals.filter((a) => a.status === "pending"),
      ).length,
  );
  const [bootError, setBootError] = useState<Error | null>(null);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    bootstrap().catch(setBootError);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#151b24" : "#ffffff");
  }, [dark]);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector('[role="dialog"], dialog[open]')
      ) {
        e.preventDefault();
        setAskOpen(true);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [setAskOpen]);
  useEffect(() => {
    setMenu(false);
    if (!location.hash) document.querySelector("#main")?.scrollTo(0, 0);
  }, [pathname]);
  if (bootError) throw bootError; // e.g. ADAPTER=live: fail loudly

  const ceo = role === "ceo";
  const sections = [
    {
      name: "Workspace",
      items: [
        { href: "/", label: ceo ? t.nav.brief : t.nav.briefVp, Icon: LayoutDashboard },
        { href: "/fleet", label: "Fleet map", Icon: Map },
        { href: "/approvals", label: t.nav.approvals, Icon: ClipboardCheck },
        { href: "/review", label: "Weekly review", Icon: CalendarCheck },
        { href: "/ask", label: t.nav.ask, Icon: MessagesSquare },
      ],
    },
    {
      name: "Departments",
      items: [
        { href: "/directors/operations", label: t.nav.operations, Icon: Truck },
        { href: "/directors/pricing", label: "Pricing & revenue", Icon: ChartNoAxesCombined, owner: true },
        { href: "/directors/maintenance", label: "Maintenance", Icon: Wrench, owner: true },
        { href: "/directors/safety", label: "Safety", Icon: ShieldCheck, owner: true },
        { href: "/directors/finance", label: "Finance", Icon: CircleDollarSign, owner: true },
        { href: "/directors/crossborder", label: "Cross-border", Icon: Container, owner: true },
      ],
    },
    {
      name: "Intelligence",
      items: [
        { href: "/directors", label: "Directors & agents", Icon: Users, owner: true },
        { href: "/systems", label: t.nav.systems, Icon: Network },
        { href: "/audit", label: t.nav.audit, Icon: ScrollText, owner: true },
        { href: "/settings", label: "Settings", Icon: Settings },
      ],
    },
  ];
  const onRole = (r: Role) => {
    switchRole(r);
    toast(`Viewing as ${roleLabel(r)}.`);
  };
  const onReset = async () => {
    setMenu(false);
    await resetDemo();
    router.push("/");
    toast("Demo reset. Seeded approvals restored. Viewing as CEO.");
  };

  return (
    <div className="app-frame flex h-dvh overflow-hidden" data-touring={demoStep !== null || undefined}>
      <aside className="hidden w-[194px] shrink-0 flex-col border-r border-line bg-panel lg:flex xl:w-[212px]">
        <div className="flex min-h-[68px] flex-col shrink-0 justify-center items-start px-5">
          <Brand />
          {config.company.name !== "Your Company" && <span className="ml-[40px] mt-0.5 text-[11px] font-semibold text-muted tracking-wide uppercase">{config.company.name}</span>}
        </div>
        <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          {sections.map((section) => (
            <div className="mb-5 last:mb-0" key={section.name}>
              <div className="mb-1.5 px-2.5 pt-2 text-[10px] font-semibold tracking-[.13em] text-muted uppercase">
                {section.name}
              </div>
              {section.items.map((n) =>
                "owner" in n && n.owner && !ceo ? null : (
                  <Link
                    key={n.href}
                    href={n.href}
                    aria-current={pathname === n.href ? "page" : undefined}
                    data-testid={`nav-${n.href === "/" ? "home" : n.href.slice(1).replace("/", "-")}`}
                    className={cn(
                      "my-0.5 flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium tracking-[-.012em] transition-colors",
                      pathname === n.href
                        ? "bg-accent-soft font-semibold text-accent"
                        : "text-ink-2 hover:bg-panel-2 hover:text-ink",
                    )}
                  >
                    <n.Icon aria-hidden strokeWidth={1.8} className="size-[17px] shrink-0" />
                    <span className="flex-1">{n.label}</span>
                    {n.href === "/approvals" && pendingCount > 0 && (
                      <span
                        data-testid="nav-approvals-count"
                        className="grid h-5 min-w-5 place-items-center rounded-md bg-accent text-[11px] font-semibold text-accent-ink"
                      >
                        {pendingCount}
                      </span>
                    )}
                  </Link>
                ),
              )}
            </div>
          ))}
        </nav>
        <div className="mx-3 mb-3 border-t border-line px-2 pt-3.5">
          <Link
            href="/systems"
            className="mb-3 flex items-center gap-2 text-xs font-medium text-ink-2 hover:text-accent"
          >
            <span className="size-1.5 rounded-full bg-teal-500" />
            {config.systems.filter((s) => s.access !== "not_connected").length} source systems
            <ArrowUpRight className="ml-auto size-3.5 text-muted" />
          </Link>
          <div data-testid="company-name" className="mb-2 truncate text-xs font-semibold text-muted">
            {config.company.name === "Your Company" ? "Transportation Brain" : "U.S. · Mexico · Canada"}
          </div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="app-header flex shrink-0 items-center justify-between gap-2 border-b border-line bg-panel px-4 sm:px-6 lg:h-[62px] lg:gap-3">
          <div className="lg:hidden">
            <Brand />
          </div>
          <button
            onClick={() => setAskOpen(true)}
            data-testid="ask-open"
            className="group hidden lg:flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-lg border border-line bg-panel-2 px-3 text-[13px] text-muted transition hover:border-accent/50 sm:max-w-[360px]"
          >
            <Search className="size-4 shrink-0 text-muted" />
            <span className="hidden truncate sm:inline">
              Ask the Brain<span className="hidden xl:inline"> about your fleet</span>…
            </span>
            <kbd className="ml-auto hidden rounded border border-line bg-panel px-1.5 py-0.5 font-sans text-[11px] sm:block">
              ⌘ K
            </kbd>
          </button>
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <SimulatedBanner inline />
            <Button
              variant="outline"
              aria-label={t.demo.start}
              className="h-8 gap-1.5 rounded-lg border-line px-2.5 text-xs max-lg:h-10 max-lg:border-0 max-lg:px-1.5 max-lg:text-accent"
              data-testid="demo-start"
              disabled={demoStep !== null}
              onClick={() => useSession.getState().setDemoStep(0)}
            >
              <Play aria-hidden className="size-3 fill-current" />
              <span className="hidden sm:block">{t.demo.start}</span>
              <span className="sm:hidden">Tour</span>
            </Button>
            <button
              data-testid="demo-reset"
              aria-label={t.demo.reset}
              onClick={onReset}
              className="hidden p-1 text-muted hover:text-accent lg:block"
              title="Reset demo"
            >
              <RotateCcw className="size-4" />
            </button>
            <button
              onClick={() => setDark(!dark)}
              className="hidden p-1 text-muted hover:text-accent lg:block"
              aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
            >
              {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
            <label className="relative flex h-11 min-w-10 cursor-pointer items-center justify-end gap-1 lg:h-8 lg:gap-2 lg:border-l lg:border-line lg:pl-4">
              <span className="flex size-8 items-center justify-center rounded-full bg-[#1b304d] text-[10px] font-semibold tracking-tight text-white dark:bg-slate-700">
                {ceo ? "CEO" : "VP"}
              </span>
              <span className="hidden text-[13px] font-semibold lg:inline">{ceo ? "CEO" : "VP Ops"}</span>
              <ChevronDown className="size-3.5 text-muted" />
              <select
                data-testid="role-switcher"
                aria-label="Role"
                value={role}
                onChange={(e) => onRole(e.target.value as Role)}
                className="absolute inset-0 size-full cursor-pointer opacity-0"
              >
                {(Object.keys(config.roles) as Role[]).map((r) => (
                  <option key={r} value={r}>
                    {roleLabel(r)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </header>
        <main id="main" className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {children}
        </main>
        {demoStep === null && <MobileBar count={pendingCount} expanded={menu} onMenu={() => setMenu(true)} />}
      </div>
      <Sheet open={menu} onOpenChange={setMenu} title="More" testId="more-sheet" width="max-w-lg">
        <nav aria-label="More destinations" className="px-4 pt-1 pb-2">
          {sections.map((section, index) => {
            const items = section.items.filter(
              (n) => (index > 0 || n.href === "/review") && (!("owner" in n && n.owner) || ceo),
            );
            return (
              <div key={section.name} className="mb-1">
                {index > 0 && (
                  <h2 className="mt-3 text-[11px] font-semibold tracking-[.09em] text-muted uppercase">
                    {section.name}
                  </h2>
                )}
                {items.map((n) => (
                  <Link
                    key={n.href}
                    href={n.href}
                    aria-current={pathname === n.href ? "page" : undefined}
                    onClick={() => setMenu(false)}
                    className={cn(
                      "flex min-h-[46px] items-center gap-3 border-b border-line text-[15px] font-medium active:bg-panel-2",
                      pathname === n.href && "text-accent",
                    )}
                  >
                    <n.Icon size={18} className="shrink-0 text-muted" />
                    {n.label}
                    <ChevronRight size={15} className="ml-auto text-muted" />
                  </Link>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="px-4 pb-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-sm font-medium">Viewing as</span>
            <div className="flex rounded-xl bg-panel-2 p-1 ring-1 ring-line">
              {(["ceo", "vp_operations"] as const).map((r) => (
                <button
                  type="button"
                  key={r}
                  aria-pressed={r === role}
                  onClick={() => {
                    onRole(r);
                    setMenu(false);
                    router.push("/");
                  }}
                  className={cn(
                    "min-h-10 rounded-lg px-3 text-[13px] font-medium",
                    r === role ? "bg-panel text-ink shadow-sm ring-1 ring-line" : "text-muted",
                  )}
                >
                  {r === "ceo" ? "CEO" : "VP Ops"}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => setDark(!dark)} className="h-11 rounded-xl text-[13px]">
              {dark ? <Sun size={16} /> : <Moon size={16} />}
              {dark ? "Light mode" : "Dark mode"}
            </Button>
            <Button onClick={onReset} className="h-11 rounded-xl text-[13px]">
              <RotateCcw size={15} />
              {t.demo.reset}
            </Button>
          </div>
        </div>
      </Sheet>
      <TraceDrawer />
      <Sheet
        open={askOpen}
        onOpenChange={setAskOpen}
        title="Ask the Brain"
        description="Scripted answers from simulated data. Every answer shows its work."
        testId="ask-sheet"
      >
        <AskPanel compact onNavigate={() => setAskOpen(false)} />
      </Sheet>
      <DemoOverlay />
      <Toaster
        position="top-center"
        toastOptions={{
          style: { background: "var(--panel)", color: "var(--ink)", border: "1px solid var(--line-strong)" },
        }}
      />
    </div>
  );
}

export function Page({
  title,
  sub,
  right,
  children,
}: {
  title: string;
  sub?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-[1540px] px-4 pt-4 pb-6 sm:px-6 sm:py-5 xl:px-7 xl:py-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-5">
        <div>
          <h1 className="text-[25px] font-semibold tracking-[-.04em] text-ink">{title}</h1>
          {sub && <p className="mt-1 text-[13px] leading-snug text-muted sm:text-sm">{sub}</p>}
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
      <div
        data-testid="role-blocked"
        className="max-w-xl rounded-xl border border-line-strong bg-panel p-5 text-sm text-ink-2"
      >
        <div className="font-semibold text-ink">Not available for your role</div>
        <p className="mt-1.5">
          {what} is not part of the {roleLabel(role)} view. The owner (CEO role) can see it and can decide who else
          should.
        </p>
        <Link href="/" className="mt-3 inline-block font-medium text-accent hover:underline">
          Back to your brief
        </Link>
      </div>
    </Page>
  );
}
