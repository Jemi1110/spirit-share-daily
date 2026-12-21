import type { ReactNode } from "react";
import { BarChart3, UserPlus, Home, Library, LogOut, MessagesSquare, Moon, Sun, User, Users, type LucideIcon } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { Logo } from "@/components/Logo";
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
  { icon: Library, label: "Biblioteca", path: "/bible" },
  { icon: Users, label: "Grupos", path: "/groups" },
  { icon: MessagesSquare, label: "Comunidad", path: "/community", paths: ["/devotionals", "/blog"] },
];

/** The sections are on top on a computer and at the bottom, within reach of the thumb, on a phone */
const Layout = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();
  const isActive = ({ path, paths = [] }: NavItem) =>
    [path, ...paths].some(item => pathname === item || pathname.startsWith(`${item}/`));

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="z-30 bg-background md:sticky md:top-0">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-10 px-4 md:h-20 lg:px-8">
          <Link to="/feed" aria-label="Strahan, ir al inicio" className="rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Logo />
          </Link>
          <nav aria-label="Principal" className="hidden items-center gap-2 md:flex">
            {navItems.map(item => (
              <Link
                key={item.path}
                to={item.path}
                aria-current={isActive(item) ? "page" : undefined}
                className="group rounded px-2.5 py-2 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className={isActive(item) ? "marker" : "px-[0.14em] text-muted-foreground transition-colors group-hover:text-foreground"}>
                  {item.label}
                </span>
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1"><NotificationsBell /><AccountMenu /></div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-32 pt-4 md:pb-20 md:pt-8 lg:px-8">{children}</main>

      <nav
        aria-label="Principal"
        className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-md items-center rounded-[1.75rem] bg-ink p-2 text-paper shadow-xl ring-1 ring-paper/10 md:hidden"
      >
        {navItems.map(item => (
          <Link
            key={item.path}
            to={item.path}
            aria-current={isActive(item) ? "page" : undefined}
            className={cn(
              "flex h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-[1.25rem] text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
              isActive(item) ? "bg-brand text-ink" : "text-paper/75"
            )}
          >
            <item.icon className="h-5 w-5" />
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
        {profile?.username.slice(0, 2)}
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
        <DropdownMenuItem onSelect={toggleTheme} className={menuItemClass}>
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          {theme === "dark" ? "Tema claro" : "Tema oscuro"}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={logout} className={menuItemClass}><LogOut className="h-4 w-4" />Cerrar sesión</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const menuItemClass = "h-11 gap-3 rounded-xl px-3";

export default Layout;
