import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** The bar on top, with room for the logo, the sections and the account. A line separates it once the page moves */
export const TopBar = ({ children }: { children: ReactNode }) => {
  const [isScrolled, setIsScrolled] = useState(false);
  useEffect(() => {
    const update = () => setIsScrolled(window.scrollY > 4);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-30 border-b bg-background/85 backdrop-blur-xl transition-colors",
        isScrolled ? "border-border" : "border-transparent"
      )}
    >
      <div className="mx-auto grid h-16 max-w-6xl grid-cols-[1fr_auto] items-center px-4 md:h-[4.5rem] md:grid-cols-[1fr_auto_1fr] lg:px-8">
        {children}
      </div>
    </header>
  );
};
