import { Toaster as Sonner, toast } from "sonner";
import { AlertTriangle, Check, Info, Loader2, X } from "lucide-react";
import { useTheme } from "@/hooks/useTheme";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const iconClass = "flex h-8 w-8 shrink-0 items-center justify-center rounded-full";

/**
 * Strahan's notices: an ink card (paper in dark mode) with the icon in a round badge.
 * Success wears the highlighter; the action is a highlighter pill too.
 */
const Toaster = ({ ...props }: ToasterProps) => {
  const { theme } = useTheme();

  return (
    <Sonner
      theme={theme}
      className="toaster group"
      gap={10}
      offset={20}
      icons={{
        success: <span className={`${iconClass} bg-brand text-ink`}><Check className="h-4 w-4" strokeWidth={3} /></span>,
        error: <span className={`${iconClass} bg-[#ff6b5b] text-ink`}><X className="h-4 w-4" strokeWidth={3} /></span>,
        warning: <span className={`${iconClass} bg-[#ffb648] text-ink`}><AlertTriangle className="h-4 w-4" strokeWidth={2.5} /></span>,
        info: <span className={`${iconClass} bg-paper/15 text-paper dark:bg-ink/10 dark:text-ink`}><Info className="h-4 w-4" strokeWidth={2.5} /></span>,
        loading: <span className={`${iconClass} bg-paper/15 text-paper dark:bg-ink/10 dark:text-ink`}><Loader2 className="h-4 w-4 animate-spin" /></span>,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: [
            "pointer-events-auto flex w-full items-center gap-3 rounded-[1.25rem] p-3 pr-4",
            "bg-ink text-paper shadow-[0_18px_40px_-12px_rgba(0,0,0,0.45)] ring-1 ring-white/10",
            "dark:bg-paper dark:text-ink dark:ring-black/10",
            "sm:w-[380px]",
          ].join(" "),
          icon: "!m-0 !h-8 !w-8 shrink-0",
          content: "flex min-w-0 flex-1 flex-col gap-0.5",
          title: "text-[15px] font-medium leading-snug",
          description: "text-sm leading-snug opacity-70",
          actionButton: [
            "!ml-auto shrink-0 rounded-full !bg-brand px-3.5 py-1.5 text-sm font-semibold !text-ink",
            "transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-ink",
          ].join(" "),
          cancelButton: "shrink-0 rounded-full px-3 py-1.5 text-sm font-medium opacity-70 hover:opacity-100",
          closeButton: "!bg-ink !text-paper !border-white/20 dark:!bg-paper dark:!text-ink dark:!border-black/10",
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
