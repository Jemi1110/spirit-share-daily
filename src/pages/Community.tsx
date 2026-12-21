import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import { ChevronDown, Trash2 } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import Layout from "@/components/Layout";
import { PageHeader } from "@/components/PageHeader";
import { PrayerForm } from "@/components/PrayerForm";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { WritingEditor } from "@/components/WritingEditor";
import { usePrayerMutations, usePrayers } from "@/hooks/usePrayers";
import { useProfile } from "@/hooks/useProfile";
import { useWritings, WRITING_KINDS, type WritingKind } from "@/hooks/useWritings";
import { cn } from "@/lib/utils";
import { formatDate, getReadingMinutes, plural } from "@/utils/format";

type Sharing = WritingKind | "prayer";

const SHARE_OPTIONS: { kind: Sharing; title: string; detail: string }[] = [
  { kind: "prayer", title: "Pedir oración", detail: "Algo que llevas en el corazón" },
  { kind: "devotionals", title: "Escribir un devocional", detail: "Una reflexión corta sobre un pasaje" },
  { kind: "blog", title: "Escribir un artículo", detail: "Algo más largo, sin prisa" },
];

/** What people share: things to read and things to pray for */
const Community = () => {
  // On a phone there's only room for one of the two
  const [searchParams, setSearchParams] = useSearchParams();
  const isPraying = searchParams.get("ver") === "oracion";
  const [sharing, setSharing] = useState<Sharing | null>(null);
  const close = () => setSharing(null);

  return (
    <Layout>
      <PageHeader
        title="Comunidad"
        description="Lo que otros escriben, y lo que necesitan que oremos."
        action={
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button size="lg">Compartir algo<ChevronDown /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={8} className="w-72 rounded-2xl p-2">
              {SHARE_OPTIONS.map(option => (
                <DropdownMenuItem key={option.kind} className="flex-col items-start gap-0 rounded-xl px-3 py-2.5" onSelect={() => setSharing(option.kind)}>
                  <span className="font-medium">{option.title}</span>
                  <span className="text-muted-foreground">{option.detail}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />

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

      <div className="mt-8 grid items-start gap-14 lg:mt-12 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className={cn(isPraying && "hidden lg:block")}><Writings /></div>
        <div className={cn(!isPraying && "hidden lg:block")}><Prayers /></div>
      </div>

      <Dialog open={sharing !== null} onOpenChange={isOpen => !isOpen && close()}>
        <DialogContent className={cn(sharing !== "prayer" && "sm:max-w-2xl")} aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{sharing === "prayer" ? "Pedir oración" : sharing && WRITING_KINDS[sharing].newTitle}</DialogTitle>
          </DialogHeader>
          {sharing === "prayer" && <PrayerForm onClose={close} />}
          {sharing && sharing !== "prayer" && <WritingEditor kind={sharing} onClose={close} />}
        </DialogContent>
      </Dialog>
    </Layout>
  );
};

const Writings = () => {
  const devotionals = useWritings("devotionals");
  const articles = useWritings("blog");

  if (devotionals.isError || articles.isError) {
    return (
      <div className="space-y-3">
        <p>No se pudieron cargar los textos.</p>
        <Button variant="outline" onClick={() => { devotionals.refetch(); articles.refetch(); }}>Intentar otra vez</Button>
      </div>
    );
  }
  if (!devotionals.data || !articles.data) return <p role="status" className="text-muted-foreground">Cargando…</p>;

  const writings = [
    ...devotionals.data.map(writing => ({ ...writing, kind: "devotionals" as const })),
    ...articles.data.map(writing => ({ ...writing, kind: "blog" as const })),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <section aria-label="Para leer">
      {writings.length === 0 && (
        <p className="max-w-sm text-muted-foreground">Nadie ha escrito todavía. Empieza tú: un pasaje que te habló y lo que te dejó.</p>
      )}
      <ul className="divide-y divide-border">
        {writings.map((writing, index) => (
          <li key={writing.id} className="py-9 first:pt-0">
            <article className="group relative">
              <h2 className={cn("text-balance break-words font-serif leading-[1.08]", index === 0 ? "text-4xl sm:text-6xl" : "text-3xl sm:text-4xl")}>
                <Link
                  to={`/${writing.kind}/${writing.id}`}
                  className="decoration-brand decoration-4 underline-offset-4 after:absolute after:inset-0 after:rounded focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring group-hover:underline"
                >
                  {writing.title}
                </Link>
              </h2>
              <p className={cn("mt-4 max-w-prose break-words text-muted-foreground", index === 0 ? "line-clamp-4 text-lg" : "line-clamp-2")}>{writing.content}</p>
              <p className="mt-5 text-sm text-muted-foreground">
                <span className="font-medium text-foreground">{writing.user.username}</span>,{" "}
                {formatDate(writing.created_at)}. {writing.kind === "blog" ? "Artículo" : "Devocional"} de {getReadingMinutes(writing.content)} min
              </p>
            </article>
          </li>
        ))}
      </ul>
    </section>
  );
};

const Prayers = () => {
  const { data: prayers, isError, refetch } = usePrayers();
  const { data: profile } = useProfile();
  const { pray, remove } = usePrayerMutations();
  const sorted = prayers && [...prayers].sort((a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <section aria-labelledby="prayers-title" className="surface lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
      <h2 id="prayers-title" className="text-xl font-medium tracking-tight">Oremos por</h2>
      {!prayers && !isError && <p role="status" className="mt-4 text-muted-foreground">Cargando…</p>}
      {isError && (
        <div className="mt-4 space-y-3">
          <p>No se pudieron cargar las peticiones.</p>
          <Button variant="outline" onClick={() => refetch()}>Intentar otra vez</Button>
        </div>
      )}
      {prayers?.length === 0 && <p className="mt-4 text-muted-foreground">No hay peticiones por ahora. Si llevas algo en el corazón, compártelo.</p>}
      <ul className="divide-y divide-border">
        {sorted?.map(prayer => (
          <li key={prayer.id} className="py-5 last:pb-0">
            <h3 className="break-words font-medium">
              {prayer.title}
              {prayer.is_answered && <span className="ml-2 rounded-full bg-brand px-2 py-0.5 text-xs text-ink">Respondida</span>}
            </h3>
            {prayer.description && <p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">{prayer.description}</p>}
            <p className="mt-2 text-sm text-muted-foreground">
              {prayer.user.username}, {formatDistanceToNow(new Date(prayer.created_at), { addSuffix: true, locale: es })}
            </p>
            <div className="mt-3 flex items-center gap-3 text-sm">
              <Button variant="outline" size="sm" disabled={pray.isPending} onClick={() => pray.mutate(prayer.id)}>Oré por esto</Button>
              {prayer.prayer_count > 0 && (
                <span className="text-muted-foreground">{plural(prayer.prayer_count, "persona oró", "personas oraron")}</span>
              )}
              {prayer.user.id === profile?.id && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="-mr-2 ml-auto h-9 w-9"
                  aria-label={`Eliminar «${prayer.title}»`}
                  title="Eliminar"
                  disabled={remove.isPending}
                  onClick={() => {
                    if (window.confirm("¿Eliminar esta petición? No se puede deshacer.")) remove.mutate(prayer.id);
                  }}
                >
                  <Trash2 />
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default Community;
