import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { BarChart3, UserPlus, Home, Library, LogOut, MessagesSquare, Moon, Search, Settings, Sun, User, Users, type LucideIcon } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { Logo } from "@/components/Logo";
import { PersonAvatar } from "@/components/PersonAvatar";
import { SearchDialog } from "@/components/SearchDialog";
import { TopBar } from "@/components/TopBar";
import { Button } from "@/components/ui/button";
import { NotificationsBell } from "@/components/NotificationsBell";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useLogout } from "@/hooks/useLogout";
import { useProfile } from "@/hooks/useProfile";
import { useTheme } from "@/hooks/useTheme";
import { cn } from "@/lib/utils";
import { getToken } from "@/services/api";

interface NavItem {
  icon: LucideIcon;
  label: string;
  path: string;
  /** Other addresses that belong to the section */
  paths?: string[];
}

const navItems: NavItem[] = [
  { icon: Home, label: "Inicio", path: "/feed" },
  { icon: Library, label: "Biblioteca", path: "/bible", paths: ["/books"] },
  { icon: Users, label: "Grupos", path: "/groups" },
  { icon: MessagesSquare, label: "Comunidad", path: "/community", paths: ["/devotionals", "/blog"] },
];

// Where the stroke under the current section was. Each page has its own bar, so it's kept outside
let lastStroke: { left: number; width: number } | null = null;

/** The stroke of highlighter under the current section. It slides from the one before */
const CurrentStroke = () => {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const stroke = ref.current;
    if (!stroke) return;
    const { left, width } = stroke.getBoundingClientRect();
    if (width === 0) return; // Hidden, on a phone
    if (lastStroke && lastStroke.left !== left && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      stroke.animate(
        [{ transform: `translateX(${lastStroke.left - left}px) scaleX(${lastStroke.width / width})` }, { transform: "none" }],
        { duration: 350, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
      );
    }
    lastStroke = { left, width };
  }, []);
  return <span ref={ref} aria-hidden className="absolute inset-x-3 bottom-0 h-1 origin-left bg-brand" />;
};

/** The sections are on top on a computer and at the bottom, within reach of the thumb, on a phone */
const Layout = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();
  const [isSearching, setIsSearching] = useState(false);
  const isActive = ({ path, paths = [] }: NavItem) =>
    [path, ...paths].some(item => pathname === item || pathname.startsWith(`${item}/`));

  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopBar>
        <Link to="/feed" aria-label="Strahan, ir al inicio" className="justify-self-start rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background">
          <Logo />
        </Link>
        <nav aria-label="Principal" className="hidden h-full md:flex">
          {navItems.map(item => (
            <Link
              key={item.path}
              to={item.path}
              aria-current={isActive(item) ? "page" : undefined}
              className={cn(
                "relative flex h-full items-center px-3 text-[15px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring lg:px-4",
                isActive(item) ? "text-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
              {isActive(item) && <CurrentStroke />}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1 justify-self-end">
          <Button variant="ghost" size="icon" aria-label="Buscar" title="Buscar" onClick={() => setIsSearching(true)}><Search /></Button>
          <NotificationsBell />
          <AccountMenu />
        </div>
      </TopBar>
      <SearchDialog open={isSearching} onOpenChange={setIsSearching} />

      <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 md:pb-20 md:pt-10 lg:px-8">{children}</main>

      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-background/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        {navItems.map(item => (
          <Link
            key={item.path}
            to={item.path}
            aria-current={isActive(item) ? "page" : undefined}
            className={cn(
              "relative flex h-16 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              isActive(item) ? "text-foreground" : "text-muted-foreground"
            )}
          >
            {isActive(item) && <span aria-hidden className="absolute inset-x-5 top-0 h-1 bg-brand" />}
            <item.icon className="h-[22px] w-[22px]" strokeWidth={isActive(item) ? 2.4 : 1.8} />
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
};

const AccountMenu = () => {
  const { data: profile } = useProfile();
  const { theme, toggleTheme } = useTheme();
  const logout = useLogout();

  if (!getToken()) return <Button asChild><Link to="/auth">Iniciar sesión</Link></Button>;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Tu cuenta"
        className="flex h-10 w-10 items-center justify-center rounded-full bg-ink text-sm font-medium uppercase text-paper ring-offset-2 ring-offset-background transition-shadow hover:ring-2 hover:ring-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:ring-2 data-[state=open]:ring-ring dark:bg-muted"
      >
        {profile && <PersonAvatar name={profile.username} url={profile.avatar} className="h-full w-full bg-transparent text-sm text-inherit" />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={10} className="w-60 rounded-2xl p-2">
        {profile && (
          <div className="px-3 pb-3 pt-2">
            <p className="truncate font-medium">{profile.username}</p>
            <p className="truncate text-sm text-muted-foreground">{profile.email}</p>
          </div>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className={menuItemClass}><Link to="/profile"><User className="h-4 w-4" />Ver perfil</Link></DropdownMenuItem>
        <DropdownMenuItem asChild className={menuItemClass}><Link to="/stats"><BarChart3 className="h-4 w-4" />Tu lectura</Link></DropdownMenuItem>
        <DropdownMenuItem asChild className={menuItemClass}><Link to="/friends"><UserPlus className="h-4 w-4" />Amigos</Link></DropdownMenuItem>
        <DropdownMenuItem asChild className={menuItemClass}><Link to="/profile?editar=1"><Settings className="h-4 w-4" />Ajustes de la cuenta</Link></DropdownMenuItem>
        <DropdownMenuItem onSelect={toggleTheme} className={menuItemClass}>
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          {theme === "dark" ? "Tema claro" : "Tema oscuro"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={logout} className={cn(menuItemClass, "text-destructive focus:text-destructive")}><LogOut className="h-4 w-4" />Cerrar sesión</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const menuItemClass = "h-11 gap-3 rounded-xl px-3";

export default Layout;
