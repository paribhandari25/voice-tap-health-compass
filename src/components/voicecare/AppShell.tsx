import { Link } from "@tanstack/react-router";
import { House, MessageCircle, ChartNoAxesCombined } from "lucide-react";
import type { ReactNode } from "react";

export function Screen({ children, nav = true }: { children: ReactNode; nav?: boolean }) {
  return (
    <div className="min-h-screen bg-muted/60">
      <div className="mx-auto flex min-h-screen w-full max-w-[440px] flex-col bg-background font-sans text-foreground shadow-sm">
        <main className={`flex-1 ${nav ? "pb-28" : ""}`}>{children}</main>
        {nav && <BottomNav />}
      </div>
    </div>
  );
}

const tabs = [
  { to: "/home", label: "Home", Icon: House },
  { to: "/chat", label: "Chatbot", Icon: MessageCircle },
  { to: "/summary", label: "Summary", Icon: ChartNoAxesCombined },
] as const;

function BottomNav() {
  return (
    <nav className="no-print fixed bottom-0 left-1/2 z-20 w-full max-w-[440px] -translate-x-1/2 border-t border-border bg-background pb-4 pt-3">
      <ul className="grid grid-cols-3">
        {tabs.map(({ to, label, Icon }) => (
          <li key={to} className="flex justify-center">
            <Link to={to} className="group flex flex-col items-center gap-1 text-sm text-muted-foreground" activeProps={{ className: "text-primary font-semibold", "aria-current": "page" }}>
              <span className="flex h-8 w-16 items-center justify-center rounded-full group-aria-[current=page]:bg-accent">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
