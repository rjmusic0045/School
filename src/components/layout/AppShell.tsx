"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpenCheck,
  Building2,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  DatabaseBackup,
  FileSpreadsheet,
  GraduationCap,
  History,
  IndianRupee,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Plus,
  Search,
  Settings,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { apiSend } from "@/lib/api";
import { cn } from "@/lib/format";
import { useLocalFlag } from "@/lib/hooks";
import type { Role } from "@/lib/types";
import { LogoMark } from "@/components/brand/Logo";
import { CommandPalette, type Command } from "./CommandPalette";
import { useSession } from "./Session";

type Icon = React.ComponentType<{ className?: string }>;
type NavItem = { href: string; label: string; icon: Icon; roles: Role[]; group: string; exact?: boolean };

const NAV: NavItem[] = [
  { href: "/platform", label: "Overview", icon: LayoutDashboard, roles: ["super_admin"], group: "Platform", exact: true },
  { href: "/platform/schools", label: "Schools", icon: Building2, roles: ["super_admin"], group: "Platform" },

  { href: "/school", label: "Dashboard", icon: LayoutDashboard, roles: ["school_admin", "teacher"], group: "Workspace", exact: true },
  { href: "/school/daily-work", label: "Daily Work", icon: BookOpenCheck, roles: ["school_admin", "teacher"], group: "Workspace" },
  { href: "/school/students", label: "Students", icon: GraduationCap, roles: ["school_admin", "teacher"], group: "Workspace" },
  { href: "/school/fees", label: "Fees", icon: IndianRupee, roles: ["school_admin"], group: "Workspace" },
  { href: "/school/notifications", label: "Parent Messages", icon: MessageSquareText, roles: ["school_admin"], group: "Workspace" },
  { href: "/school/teachers", label: "Teachers", icon: Users, roles: ["school_admin"], group: "Manage" },
  { href: "/school/academics", label: "Classes & Subjects", icon: ClipboardList, roles: ["school_admin"], group: "Manage" },
  { href: "/school/audit-logs", label: "Activity Log", icon: History, roles: ["school_admin"], group: "Manage" },
  { href: "/school/backup", label: "Backup & Restore", icon: DatabaseBackup, roles: ["school_admin"], group: "Manage" },
  { href: "/school/settings", label: "Settings", icon: Settings, roles: ["school_admin", "teacher"], group: "Manage" },
];

const ACTIONS: Array<Omit<Command, "group"> & { roles: Role[] }> = [
  { id: "new-work", label: "Add daily work", href: "/school/daily-work/new", icon: Plus, roles: ["school_admin", "teacher"], keywords: "homework classwork publish create" },
  { id: "new-student", label: "Add a student", href: "/school/students/new", icon: UserPlus, roles: ["school_admin", "teacher"], keywords: "admission create" },
  { id: "import", label: "Import students from Excel", href: "/school/students/import", icon: FileSpreadsheet, roles: ["school_admin", "teacher"], keywords: "upload xlsx bulk" },
  { id: "class-teachers", label: "Assign class teachers", href: "/school/academics?tab=class-teachers", icon: Users, roles: ["school_admin"], keywords: "section incharge allocate" },
  { id: "backup", label: "Back up or restore school data", href: "/school/backup", icon: DatabaseBackup, roles: ["school_admin"], keywords: "backup restore download google drive email recovery key" },
  { id: "password", label: "Change password", href: "/school/settings", icon: KeyRound, roles: ["school_admin", "teacher"], keywords: "account security" },
  { id: "schools", label: "Review school registrations", href: "/platform/schools", icon: Building2, roles: ["super_admin"], keywords: "approve pending" },
];

const ROLE_LABEL: Record<Role, string> = { super_admin: "Platform Admin", school_admin: "School Admin", teacher: "Teacher" };

const initials = (name: string) =>
  name
    .replace(/[^\p{L}\s]/gu, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

export function AppShell({ children }: { children: React.ReactNode }) {
  const { me } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useLocalFlag("sidebar-collapsed");
  // The mobile drawer is open only for the page it was opened on, so navigating closes it.
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const mobileOpen = drawerPath === pathname;
  const setMobileOpen = (open: boolean) => setDrawerPath(open ? pathname : null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Accounts on a temporary password are blocked by the API until they choose their own.
  useEffect(() => {
    if (me?.mustChangePassword) router.replace(`/change-password?next=${encodeURIComponent(pathname)}`);
  }, [me?.mustChangePassword, pathname, router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => !menuRef.current?.contains(e.target as Node) && setMenuOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const logout = async () => {
    await apiSend("/api/auth/logout", "POST").catch(() => {});
    router.replace("/login");
  };

  const items = NAV.filter((n) => me && n.roles.includes(me.role));
  const groups = [...new Set(items.map((n) => n.group))];
  const isActive = (n: NavItem) => (n.exact ? pathname === n.href : pathname === n.href || pathname.startsWith(n.href + "/"));
  const current = items.find(isActive);
  const title = me?.role === "super_admin" ? "SchoolConnect" : (me?.school?.name ?? "SchoolConnect");
  const isSchoolUser = me?.role === "school_admin" || me?.role === "teacher";

  const commands: Command[] = me
    ? [
        ...ACTIONS.filter((a) => a.roles.includes(me.role)).map((a) => ({ ...a, group: "Quick actions" })),
        ...items.map((n) => ({ id: n.href, label: n.label, href: n.href, icon: n.icon, group: "Go to" })),
      ]
    : [];

  const sidebar = (mobile: boolean) => {
    const wide = !collapsed || mobile;
    return (
      <div className="relative flex h-full flex-col overflow-hidden">
        <div className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full bg-brand-600/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -right-24 h-72 w-72 rounded-full bg-violet-600/15 blur-3xl" />
        <div className={cn("relative flex h-16 items-center gap-3 px-4", !wide && "justify-center px-2")}>
          {me?.school?.hasLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/api/school/logo" alt="" className="h-9 w-9 shrink-0 rounded-xl bg-white object-contain p-0.5" />
          ) : (
            <LogoMark className="rounded-xl shadow-lg shadow-brand-900/40" />
          )}
          {wide && (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">{title}</p>
              <p className="truncate text-xs text-slate-400">{me ? ROLE_LABEL[me.role] : " "}</p>
            </div>
          )}
          {mobile && (
            <button className="ml-auto text-slate-400" onClick={() => setMobileOpen(false)} aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {wide && (
          <div className="relative px-3 pb-2">
            <button
              onClick={() => setPaletteOpen(true)}
              className="flex w-full items-center gap-2 rounded-xl bg-white/[0.04] px-3 py-2 text-sm text-slate-400 ring-1 ring-inset ring-white/[0.08] transition hover:bg-white/[0.07] hover:text-slate-200"
            >
              <Search className="h-4 w-4" />
              <span className="flex-1 text-left">Search…</span>
              <kbd className="rounded border border-white/10 px-1.5 text-[10px] font-medium">Ctrl K</kbd>
            </button>
          </div>
        )}

        <nav className="relative flex-1 overflow-y-auto px-3 pb-3">
          {groups.map((g) => (
            <div key={g} className="mt-3">
              {wide ? (
                <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{g}</p>
              ) : (
                <div className="mx-auto mb-2 h-px w-6 bg-white/10" />
              )}
              <div className="space-y-0.5">
                {items
                  .filter((n) => n.group === g)
                  .map((n) => {
                    const active = isActive(n);
                    return (
                      <Link
                        key={n.href}
                        href={n.href}
                        title={!wide ? n.label : undefined}
                        className={cn(
                          "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition",
                          active
                            ? "bg-gradient-to-r from-white/[0.12] to-white/[0.03] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.06)] ring-1 ring-inset ring-white/[0.08]"
                            : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-100",
                          !wide && "justify-center px-2",
                        )}
                      >
                        {active && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-gradient-to-b from-brand-300 to-violet-400 shadow-[0_0_12px_rgb(129_140_248/0.8)]" />}
                        <n.icon className={cn("h-[18px] w-[18px] shrink-0 transition", active ? "text-brand-300" : "text-slate-500 group-hover:text-slate-300")} />
                        {wide && <span className="truncate">{n.label}</span>}
                      </Link>
                    );
                  })}
              </div>
            </div>
          ))}
        </nav>

        <div className="relative border-t border-white/[0.06] p-3">
          {me && (
            <div className={cn("mb-2 flex items-center gap-3 rounded-xl p-2", wide && "bg-white/[0.04] ring-1 ring-inset ring-white/[0.06]", !wide && "justify-center")}>
              <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-violet-500 text-xs font-semibold text-white ring-2 ring-white/10">
                {initials(me.name)}
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0b0c18]" />
              </span>
              {wide && (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-white">{me.name}</p>
                    <p className="truncate text-xs text-slate-400">{ROLE_LABEL[me.role]}</p>
                  </div>
                  <button onClick={logout} className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white/10 hover:text-rose-300" aria-label="Sign out" title="Sign out">
                    <LogOut className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>
          )}
          {!mobile && (
            <button
              onClick={() => setCollapsed(!collapsed)}
              className="hidden w-full items-center justify-center gap-2 rounded-xl py-1.5 text-xs text-slate-500 transition hover:bg-white/5 hover:text-slate-300 lg:flex"
              aria-label="Toggle sidebar"
            >
              {collapsed ? <ChevronsRight className="h-4 w-4" /> : <><ChevronsLeft className="h-4 w-4" /> Collapse</>}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen">
      <aside className={cn("fixed inset-y-0 left-0 z-30 hidden border-r border-white/[0.04] bg-[#0b0c18] transition-[width] duration-200 lg:block", collapsed ? "w-[76px]" : "w-64")}>{sidebar(false)}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="animate-fade-in absolute inset-0 bg-slate-950/50 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="animate-fade-in absolute inset-y-0 left-0 w-72 bg-[#0b0c18] shadow-2xl">{sidebar(true)}</aside>
        </div>
      )}

      <div className={cn("relative transition-[padding] duration-200", collapsed ? "lg:pl-[76px]" : "lg:pl-64")}>
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-80 bg-gradient-to-b from-brand-100/50 via-violet-50/30 to-transparent" />
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200/60 bg-white/70 px-4 shadow-[0_1px_0_rgb(255_255_255/0.6)_inset] backdrop-blur-xl backdrop-saturate-150 sm:px-6">
          <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <div className="hidden min-w-0 items-center gap-2 text-sm sm:flex">
            <span className="text-slate-400">{current?.group ?? ""}</span>
            {current && <span className="text-slate-300">/</span>}
            <span className="truncate font-medium text-slate-800">{current?.label ?? ""}</span>
          </div>
          <div className="flex-1" />
          <button
            onClick={() => setPaletteOpen(true)}
            className="flex h-9 items-center gap-2 rounded-[10px] bg-white px-3 text-sm text-slate-400 shadow-[0_1px_2px_rgb(15_23_42/0.04)] ring-1 ring-inset ring-slate-200 transition hover:text-slate-600 hover:ring-slate-300 md:w-64"
            aria-label="Search"
          >
            <Search className="h-4 w-4" />
            <span className="hidden flex-1 text-left md:block">Search or jump to…</span>
            <kbd className="hidden rounded border border-slate-200 bg-slate-50 px-1.5 text-[10px] font-medium text-slate-500 md:block">Ctrl K</kbd>
          </button>
          {isSchoolUser && (
            <Link
              href="/school/daily-work/new"
              className="hidden h-9 items-center gap-1.5 rounded-[10px] bg-gradient-to-b from-brand-500 to-brand-600 px-3.5 text-sm font-medium text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_1px_2px_rgb(67_56_202/0.35),0_4px_12px_-4px_rgb(79_70_229/0.55)] transition hover:to-brand-700 active:scale-[0.98] sm:inline-flex"
            >
              <Plus className="h-4 w-4" /> New work
            </Link>
          )}
          {me && (
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setMenuOpen((o) => !o)}
                className="flex items-center gap-2 rounded-full p-0.5 pr-1.5 transition hover:bg-slate-100"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-violet-500 text-xs font-semibold text-white shadow-md shadow-brand-500/30 ring-2 ring-white">{initials(me.name)}</span>
                <ChevronDown className="hidden h-4 w-4 text-slate-400 sm:block" />
              </button>
              {menuOpen && (
                <div role="menu" className="animate-scale-in absolute right-0 top-full mt-2 w-64 overflow-hidden rounded-2xl bg-white shadow-[0_0_0_1px_rgb(15_23_42/0.08),0_16px_40px_-12px_rgb(15_23_42/0.25)]">
                  <div className="border-b border-slate-100 px-4 py-3">
                    <p className="truncate text-sm font-semibold text-slate-900">{me.name}</p>
                    <p className="truncate text-xs text-slate-500">
                      {ROLE_LABEL[me.role]}
                      {me.school ? ` · ${me.school.name}` : ""}
                    </p>
                  </div>
                  <div className="p-1.5">
                    {isSchoolUser && (
                      <Link role="menuitem" href="/school/settings" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-slate-700 hover:bg-slate-50">
                        <Settings className="h-4 w-4 text-slate-400" /> Settings
                      </Link>
                    )}
                    <button
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        setPaletteOpen(true);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <Search className="h-4 w-4 text-slate-400" /> Search
                    </button>
                    <button role="menuitem" onClick={logout} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-rose-600 hover:bg-rose-50">
                      <LogOut className="h-4 w-4" /> Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </header>
        <main className="relative mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-8">{children}</main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} commands={commands} />
    </div>
  );
}
