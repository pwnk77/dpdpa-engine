import type { ReactNode } from "react";

// One stroke weight, one grid. Small on purpose: these carry navigation, not decoration.
const PATHS: Record<string, ReactNode> = {
  home: <><path d="M3 10.8 12 3l9 7.8" /><path d="M5 9.6V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.6" /></>,
  grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.4" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.4" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.4" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.4" /></>,
  book: <><path d="M6.5 3H19v18H6.5A1.5 1.5 0 0 1 5 19.5v-15A1.5 1.5 0 0 1 6.5 3z" /><path d="M9 7.5h6M9 11h4" /></>,
  building: <><path d="M4 21V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v15" /><path d="M15 10h3.5a1 1 0 0 1 1 1v10" /><path d="M8 8h3M8 12h3M8 16h3" /><path d="M3 21h18" /></>,
  list: <><path d="M9 6h11M9 12h11M9 18h11" /><path d="m3.5 6 1.3 1.3L7 5" /><path d="m3.5 12 1.3 1.3L7 11" /><path d="m3.5 18 1.3 1.3L7 17" /></>,
  map: <><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z" /><path d="M9 4v14M15 6v14" /></>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5z" /><path d="m3 13 9 5 9-5" /></>,
  clipboard: <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9.5 4a2.5 2.5 0 0 1 5 0" /><path d="M9 11h6M9 15h4" /></>,
  scale: <><path d="M12 3.5v17M6.5 20.5h11M4 7.5h16" /><path d="M7.5 7.5 4.5 14h6l-3-6.5zM16.5 7.5 13.5 14h6l-3-6.5z" /></>,
  shield: <><path d="M12 3 5 6v5.6c0 4.2 3 7.7 7 9.4 4-1.7 7-5.2 7-9.4V6l-7-3z" /></>,
  sliders: <><path d="M4 7.5h5M14 7.5h6M4 16.5h9M18 16.5h2" /><circle cx="11.5" cy="7.5" r="2.2" /><circle cx="15.5" cy="16.5" r="2.2" /></>,
  users: <><circle cx="9" cy="8" r="3.2" /><path d="M3.5 20a5.5 5.5 0 0 1 11 0" /><path d="M16 5.6a3 3 0 0 1 0 5.8" /><path d="M17.6 14.6A5.5 5.5 0 0 1 21 20" /></>,
  alert: <><path d="M12 4.2 3.2 20h17.6L12 4.2z" /><path d="M12 10v4.2M12 17.2h.01" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.4v.4" /><path d="M12 17h.01" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5.3l3 1.8" /></>,
  git: <><circle cx="7" cy="6" r="2.4" /><circle cx="7" cy="18" r="2.4" /><circle cx="17" cy="12" r="2.4" /><path d="M7 8.4v7.2" /><path d="M9.4 6H14a3 3 0 0 1 3 3v.6" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5.2M12 7.8h.01" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4" /></>,
  moon: <><path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.2 8.2 0 1 0 10.2 10.2z" /></>,
  panelClose: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M9.5 4.5v15" /><path d="m14.5 9.5-2.5 2.5 2.5 2.5" /></>,
  panelOpen: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M9.5 4.5v15" /><path d="m12.5 9.5 2.5 2.5-2.5 2.5" /></>,
  menu: <><path d="M3.5 6.5h17M3.5 12h17M3.5 17.5h17" /></>,
  check: <><path d="m5 12.5 4.5 4.5L19 7.5" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.4 15.4 4.1 4.1" /></>,
};

export function Icon({ name, size = 16, className }: { name: string; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {PATHS[name] ?? PATHS.info}
    </svg>
  );
}

// The sidebar uses the page's route to pick its glyph.
export const ROUTE_ICON: Record<string, string> = {
  "/": "home",
  "/dashboard": "grid",
  "/start": "book",
  "/profile": "building",
  "/scoping": "list",
  "/register": "map",
  "/silos": "layers",
  "/assess": "clipboard",
  "/obligations": "scale",
  "/sector": "shield",
  "/controls": "sliders",
  "/workshop": "users",
  "/gaps": "alert",
  "/questions": "help",
  "/log": "clock",
  "/changes": "git",
  "/guide": "info",
};
