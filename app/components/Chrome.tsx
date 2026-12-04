"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon, ROUTE_ICON } from "./Icons";

export interface Route { href: string; label: string; group?: string | null }
export interface NavGroup { label: string | null; note?: string | null; state?: string | null; links: { href: string; label: string }[] }

// Pages that are not in the sidebar still need a readable name in the breadcrumb.
const EXTRA: Record<string, string> = {
  engagements: "Engagements",
  team: "Team and roles",
  "new-flow": "New flow",
  files: "Evidence file",
};

const tidy = (segment: string) => {
  const key = segment.toLowerCase();
  if (EXTRA[key]) return EXTRA[key];
  const words = decodeURIComponent(segment).replace(/[-_]/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

// Longest matching route for the current address, so /assess/ACT-1 highlights Assessment.
function matchFor(pathname: string, routes: Route[]) {
  return routes
    .filter((r) => r.href !== "/" && (pathname === r.href || pathname.startsWith(`${r.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

const store = {
  get(key: string) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* private mode */ } },
};

export function SideNav({ groups }: { groups: NavGroup[] }) {
  const pathname = usePathname();
  const all = groups.flatMap((g) => g.links);
  const active = matchFor(pathname, all.map((l) => ({ href: l.href, label: l.label })));
  const close = () => { if (typeof document !== "undefined") delete document.documentElement.dataset.nav; };

  // On a narrow screen the menu is an overlay: a click on the page behind it closes it.
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (document.documentElement.dataset.nav !== "open") return;
      const side = document.getElementById("side");
      if (side && !side.contains(e.target as Node)) close();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  return (
    <nav aria-label="Engagement sections">
      {groups.map((g, i) => (
        <div key={i} className="navgroup">
          {g.label && (
            <div className="navlabel">
              {g.label}
              {g.state && <span className={`dot ${g.state}`} title={g.note ?? undefined} aria-hidden="true" />}
            </div>
          )}
          {g.links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              title={l.label}
              aria-current={active?.href === l.href ? "page" : undefined}
              onClick={close}
            >
              <Icon name={ROUTE_ICON[l.href] ?? "info"} />
              <span className="lbl">{l.label}</span>
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

export function RailToggle() {
  return (
    <button
      type="button"
      className="icon-btn rail-toggle"
      title="Collapse or expand the sidebar"
      aria-label="Collapse or expand the sidebar"
      onClick={() => {
        const html = document.documentElement;
        const on = html.dataset.rail === "on";
        if (on) delete html.dataset.rail; else html.dataset.rail = "on";
        store.set("tmt-rail", on ? "off" : "on");
      }}
    >
      <span className="rail-collapse"><Icon name="panelClose" /></span>
      <span className="rail-expand"><Icon name="panelOpen" /></span>
    </button>
  );
}

export function ThemeToggle() {
  return (
    <button
      type="button"
      className="icon-btn theme-toggle"
      title="Switch between light and dark"
      aria-label="Switch between light and dark"
      onClick={() => {
        const html = document.documentElement;
        const next = html.dataset.theme === "dark" ? "light" : "dark";
        html.dataset.theme = next;
        store.set("tmt-theme", next);
      }}
    >
      <span className="sun"><Icon name="sun" /></span>
      <span className="moon"><Icon name="moon" /></span>
    </button>
  );
}

export function TopBar({ routes }: { routes: Route[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const best = matchFor(pathname, routes);
  const rest = best ? pathname.slice(best.href.length).split("/").filter(Boolean) : pathname.split("/").filter(Boolean);
  const trail = [
    { href: "/", label: "Home" },
    ...(best ? [best] : []),
    ...rest.map((s) => ({ href: pathname, label: tidy(s) })),
  ];

  const hits = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = term
      ? routes.filter((r) => r.label.toLowerCase().includes(term) || (r.group ?? "").toLowerCase().includes(term))
      : routes;
    return list.slice(0, 7);
  }, [q, routes]);

  useEffect(() => { setI(0); }, [q]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
        setOpen(true);
      }
      if (e.key === "Escape") { setOpen(false); input.current?.blur(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const go = (href: string) => {
    setOpen(false);
    setQ("");
    input.current?.blur();
    router.push(href);
  };

  return (
    <header className="topbar" data-scrolled={scrolled ? "true" : "false"}>
      <button
        className="icon-btn menu-btn"
        aria-label="Open navigation"
        aria-controls="side"
        onClick={() => {
          const html = document.documentElement;
          if (html.dataset.nav === "open") delete html.dataset.nav; else html.dataset.nav = "open";
        }}
      >
        <Icon name="menu" />
      </button>
      <RailToggle />

      <div className="crumbs" aria-label="Breadcrumb">
        {trail.map((t, n) => (
          <span key={`${t.href}-${n}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0 }}>
            {n > 0 && <span className="sep" aria-hidden="true">/</span>}
            {n < trail.length - 1
              ? <Link href={t.href}>{t.label}</Link>
              : <span className="here" aria-current="page">{t.label}</span>}
          </span>
        ))}
      </div>

      <div className="spacer" />

      <div className="jump" ref={box}>
        <input
          ref={input}
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setI((n) => Math.min(n + 1, hits.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setI((n) => Math.max(n - 1, 0)); }
            if (e.key === "Enter" && hits[i]) { e.preventDefault(); go(hits[i].href); }
          }}
          placeholder="Go to a page"
          aria-label="Go to a page"
          aria-expanded={open}
          role="combobox"
          aria-controls="jump-list"
        />
        <kbd aria-hidden="true">⌘K</kbd>
        {open && (
          <div className="jump-results" id="jump-list" role="listbox">
            {hits.length === 0 && <div className="none">No page matches “{q}”.</div>}
            {hits.map((r, n) => (
              <a
                key={r.href}
                href={r.href}
                role="option"
                aria-selected={n === i}
                data-active={n === i}
                onMouseEnter={() => setI(n)}
                onClick={(e) => { e.preventDefault(); go(r.href); }}
              >
                <span>{r.label}</span>
                {r.group && <span className="g">{r.group}</span>}
              </a>
            ))}
          </div>
        )}
      </div>

      <ThemeToggle />
    </header>
  );
}

// The engagement's testing progress, as a ring in the sidebar.
export function Ring({ pct, label }: { pct: number; label: string }) {
  const r = 17;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, pct));
  return (
    <div className="pulse">
      <svg className="ring" width="42" height="42" viewBox="0 0 42 42" role="img" aria-label={`${label}: ${v}%`}>
        <circle cx="21" cy="21" r={r} fill="none" stroke="var(--track)" strokeWidth="3.5" />
        <circle
          cx="21" cy="21" r={r} fill="none"
          stroke={v === 100 ? "var(--low)" : "var(--accent)"}
          strokeWidth="3.5" strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * v) / 100}
          transform="rotate(-90 21 21)"
          style={{ animation: "draw .9s var(--ease) both" }}
        />
        <text x="21" y="25" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">{v}%</text>
      </svg>
      <div className="txt">
        <strong>{label}</strong>
        tests recorded
      </div>
    </div>
  );
}

// One quiet rise per navigation, keyed on the address so it plays once per page.
export function PageFade({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return <div key={pathname} className="page-in">{children}</div>;
}
