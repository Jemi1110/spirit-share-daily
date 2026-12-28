import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { PersonAvatar } from "@/components/PersonAvatar";
import { useProfile } from "@/hooks/useProfile";
import { cn } from "@/lib/utils";
import { getToken } from "@/services/api";

const TABS = [
  { label: "Perfil", to: "/profile" },
  { label: "Libros", to: "/bible" },
  { label: "Subrayados", to: "/bible?vista=subrayados" },
  { label: "Marcadores", to: "/bible?vista=marcadores" },
  { label: "Grupos", to: "/groups" },
  { label: "Amigos", to: "/friends" },
  { label: "Estadísticas", to: "/stats" },
];

/** Who the user is and the pages about them. Visitors don't have it */
export const ProfileNav = ({ action }: { action?: ReactNode }) => {
  const { pathname, search } = useLocation();
  const { data: profile } = useProfile();
  const tabsRef = useRef<HTMLElement>(null);
  // On a phone they don't all fit: moves the row so the current one is seen
  useLayoutEffect(() => {
    const tabs = tabsRef.current;
    const tab = tabs?.querySelector<HTMLElement>("[aria-current]");
    if (tabs && tab) tabs.scrollLeft += tab.getBoundingClientRect().right - tabs.getBoundingClientRect().right + 16;
  }, [pathname, search]);
  if (!getToken()) return null;

  // Some tabs are views of the library
  const view = `${pathname}?vista=${new URLSearchParams(search).get("vista")}`;
  const current = TABS.some(tab => tab.to === view) ? view : pathname;

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-4 border-b border-border">
      <PersonAvatar name={profile?.username || ""} url={profile?.avatar} className="h-14 w-14 text-base sm:mb-4 sm:h-16 sm:w-16" />
      <div className="order-last min-w-0 basis-full sm:order-none sm:flex-1 sm:basis-0 sm:self-end">
        <p className="hidden min-h-6 truncate font-medium sm:block">{profile?.username}</p>
        <nav ref={tabsRef} aria-label="Tu cuenta" className="-mx-4 flex overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
          {TABS.map(tab => (
            <Link
              key={tab.to}
              to={tab.to}
              aria-current={tab.to === current ? "page" : undefined}
              className={cn(
                "mr-6 flex h-11 shrink-0 items-center border-b-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                tab.to === current ? "border-brand text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      </div>
      <p className="min-w-0 flex-1 truncate font-medium sm:hidden">{profile?.username}</p>
      {action}
    </div>
  );
};
