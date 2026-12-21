import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Prayers } from "@/components/community/Prayers";
import { ShareSomething, type Sharing } from "@/components/community/ShareSomething";
import { Writings } from "@/components/community/Writings";
import Layout from "@/components/Layout";
import { PageHeader } from "@/components/PageHeader";
import { PrayerForm } from "@/components/PrayerForm";
import { SeriesRow } from "@/components/series/SeriesRow";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { WritingEditor } from "@/components/WritingEditor";
import { WRITING_KINDS } from "@/hooks/useWritings";
import { cn } from "@/lib/utils";
import { getToken } from "@/services/api";

/** What people share: things to read and things to pray for */
const Community = () => {
  // On a phone there's only room for one of the two
  const [searchParams, setSearchParams] = useSearchParams();
  const isPraying = searchParams.get("ver") === "oracion";
  const navigate = useNavigate();
  const [sharing, setSharing] = useState<{ kind: Sharing; question?: string } | null>(null);
  const close = () => setSharing(null);
  const share = (kind: Sharing, question?: string) => (getToken() ? setSharing({ kind, question }) : navigate("/auth"));

  return (
    <Layout>
      <PageHeader title="Comunidad" description="Lo que otros escriben, y lo que necesitan que oremos." />

      <div className="mt-6"><ShareSomething onShare={share} /></div>

      <div className="mt-8 empty:hidden">
        <SeriesRow title="Planes devocionales" description="De Strahan y sus aliados, para todos. Un texto cada día." />
      </div>

      <div role="group" aria-label="Qué ver" className="mt-6 grid grid-cols-2 rounded-full bg-muted p-1 lg:hidden">
        {[{ label: "Para leer", value: false }, { label: "Para orar", value: true }].map(({ label, value }) => (
          <button
            key={label}
            type="button"
            aria-pressed={isPraying === value}
            onClick={() => setSearchParams(value ? { ver: "oracion" } : {}, { replace: true })}
            className={cn(
              "h-10 rounded-full text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isPraying === value ? "bg-card" : "text-muted-foreground"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-6 grid items-start gap-6 lg:mt-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8">
        <div className={cn("min-w-0", isPraying && "hidden lg:block")}><Writings /></div>
        <div className={cn("min-w-0", !isPraying && "hidden lg:block")}><Prayers onAsk={() => share("prayer")} /></div>
      </div>

      <Dialog open={sharing !== null} onOpenChange={isOpen => !isOpen && close()}>
        <DialogContent className={cn(sharing?.kind !== "prayer" && "sm:max-w-2xl")} aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{sharing?.kind === "prayer" ? "Pedir oración" : sharing && WRITING_KINDS[sharing.kind].newTitle}</DialogTitle>
          </DialogHeader>
          {sharing?.kind === "prayer" && <PrayerForm onClose={close} />}
          {sharing && sharing.kind !== "prayer" && <WritingEditor kind={sharing.kind} question={sharing.question} onClose={close} />}
        </DialogContent>
      </Dialog>
    </Layout>
  );
};

export default Community;
