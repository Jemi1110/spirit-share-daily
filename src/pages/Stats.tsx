import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { addDays, eachMonthOfInterval, format, parseISO, startOfMonth, subDays, subMonths } from "date-fns";
import { es } from "date-fns/locale";
import { Link } from "react-router-dom";
import Layout from "@/components/Layout";
import { PageHeader } from "@/components/PageHeader";
import { ProfileNav } from "@/components/ProfileNav";
import { Button } from "@/components/ui/button";
import { useChaptersRead } from "@/hooks/useBible";
import { cn } from "@/lib/utils";
import { readingTimeAPI } from "@/services/api";
import { BIBLE_SECTIONS } from "@/utils/bibleCanon";
import { plural } from "@/utils/format";
import { getToday, toDateString } from "@/utils/readingPlan";

interface Stats {
  goal_minutes: number;
  streak: number;
  best_streak: number;
  days: { date: string; seconds: number; is_goal_met: boolean }[];
  book_highlights: number;
  bible_highlights: number;
  notes: number;
  books: { id: string; name: string; progress: number }[];
}

const RANGES = {
  week: { label: "7 días", title: "Minutos de lectura, los últimos 7 días" },
  month: { label: "30 días", title: "Minutos de lectura, los últimos 30 días" },
  year: { label: "12 meses", title: "Horas de lectura por mes, el último año" },
} as const;
type Range = keyof typeof RANGES;

const formatTime = (seconds: number) => {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
};

/** A round number above the highest value, for the top of the axis */
const niceMax = (value: number) => {
  if (value <= 0) return 1;
  const step = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 2.5, 5, 10].map(multiple => multiple * step).find(candidate => candidate >= value)!;
};

const StatsPage = () => {
  const { data: stats, isError, refetch } = useQuery({
    queryKey: ["reading-stats"],
    queryFn: () => readingTimeAPI.getStats(getToday()) as Promise<Stats>,
  });
  const { chaptersRead } = useChaptersRead();

  return (
    <Layout>
      <div className="space-y-8">
        <ProfileNav />
        <PageHeader title="Tu lectura" description="Cuánto lees, tu constancia y lo que llevas de cada libro." />
        {isError && (
          <div className="space-y-3">
            <p>No se pudieron cargar tus estadísticas.</p>
            <Button variant="outline" onClick={() => refetch()}>Intentar otra vez</Button>
          </div>
        )}
        {!stats && !isError && <p role="status" className="text-muted-foreground">Cargando…</p>}
        {stats && <StatsContent stats={stats} chaptersRead={chaptersRead} />}
      </div>
    </Layout>
  );
};

const StatsContent = ({ stats, chaptersRead }: { stats: Stats; chaptersRead: string[] }) => {
  const totalSeconds = stats.days.reduce((sum, day) => sum + day.seconds, 0);
  const daysRead = stats.days.filter(day => day.seconds >= 60).length;

  return (
    <>
      <section aria-label="Resumen" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="surface-ink col-span-2 flex flex-col justify-between gap-6 lg:col-span-1">
          <h2 className="text-sm text-paper/70">Tiempo leyendo</h2>
          <p className="text-5xl font-medium tracking-tight">{formatTime(totalSeconds)}</p>
        </div>
        <Tile label="Días con lectura" value={String(daysRead)} />
        <Tile label="Racha" value={String(stats.streak)} detail={`La mejor: ${plural(stats.best_streak, "día", "días")}`} isBrand={stats.streak > 0} />
        <Tile
          label="Subrayados"
          value={String(stats.book_highlights + stats.bible_highlights)}
          detail={stats.notes > 0 ? plural(stats.notes, "nota escrita", "notas escritas") : undefined}
          className="col-span-2 sm:col-span-1"
        />
      </section>

      <ReadingChart days={stats.days} goalMinutes={stats.goal_minutes} />

      <div className="grid gap-4 lg:grid-cols-2">
        <BibleProgress chaptersRead={chaptersRead} />
        <section className="surface">
          <h2 className="font-medium">Tus libros</h2>
          {stats.books.length === 0 && (
            <p className="mt-3 text-sm text-muted-foreground">Cuando abras un libro de tu biblioteca, aquí verás cuánto llevas.</p>
          )}
          <ul className="mt-4 space-y-4">
            {stats.books.map(book => (
              <li key={book.id}>
                <Link to={`/collaborative-reader/${book.id}`} className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-card">
                  <span className="flex items-baseline justify-between gap-4 text-sm">
                    <span className="truncate font-medium group-hover:underline">{book.name.replace(/\.epub$/i, "")}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{book.progress >= 100 ? "Terminado" : `${Math.round(book.progress)}%`}</span>
                  </span>
                  <Meter value={book.progress} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
};

const Tile = ({ label, value, detail, isBrand, className }: { label: string; value: string; detail?: string; isBrand?: boolean; className?: string }) => (
  <div className={cn(isBrand ? "surface-brand" : "surface", "flex flex-col justify-between gap-6", className)}>
    <h2 className={cn("text-sm", isBrand ? "text-ink/70" : "text-muted-foreground")}>{label}</h2>
    <p>
      <span className="block font-dots text-6xl leading-none">{value}</span>
      {detail && <span className={cn("mt-2 block text-sm", isBrand ? "text-ink/70" : "text-muted-foreground")}>{detail}</span>}
    </p>
  </div>
);

const Meter = ({ value }: { value: number }) => (
  <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted">
    <span className="block h-full rounded-full bg-foreground" style={{ width: `${Math.min(100, Math.max(value, value > 0 ? 1.5 : 0))}%` }} />
  </span>
);

interface Bar {
  key: string;
  /** Under the bar */
  label: string;
  /** In the tooltip and the table */
  name: string;
  value: number;
}

const getBars = (days: Stats["days"], range: Range): Bar[] => {
  const seconds = new Map(days.map(day => [day.date, day.seconds]));
  const today = new Date();
  if (range === "year") {
    return eachMonthOfInterval({ start: startOfMonth(subMonths(today, 11)), end: today }).map(month => {
      const key = format(month, "yyyy-MM");
      const total = days.filter(day => day.date.startsWith(key)).reduce((sum, day) => sum + day.seconds, 0);
      return { key, label: format(month, "MMMMM", { locale: es }).toUpperCase(), name: format(month, "MMMM yyyy", { locale: es }), value: total / 3600 };
    });
  }
  const count = range === "week" ? 7 : 30;
  return Array.from({ length: count }, (_, index) => {
    const date = addDays(subDays(today, count - 1), index);
    const key = toDateString(date);
    const isLabeled = range === "week" || index % 7 === (count - 1) % 7;
    return {
      key,
      label: isLabeled ? format(date, range === "week" ? "EEEEE" : "d MMM", { locale: es }) : "",
      name: format(date, "EEEE d 'de' MMMM", { locale: es }),
      value: (seconds.get(key) || 0) / 60,
    };
  });
};

/** One series, so no legend: the title says what the bars are */
const ReadingChart = ({ days, goalMinutes }: { days: Stats["days"]; goalMinutes: number }) => {
  const [range, setRange] = useState<Range>("week");
  const [active, setActive] = useState<string | null>(null);
  const bars = getBars(days, range);
  const isYear = range === "year";
  const unit = isYear ? "h" : "min";
  const goal = isYear ? null : goalMinutes;
  const max = niceMax(Math.max(...bars.map(bar => bar.value), goal || 0));
  const ticks = [0, max / 2, max];
  const formatValue = (value: number) => (isYear ? `${value.toFixed(1).replace(".0", "")} h` : `${Math.round(value)} min`);

  return (
    <section className="surface" aria-labelledby="chart-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="chart-title" className="font-medium">{RANGES[range].title}</h2>
        <div role="group" aria-label="Periodo" className="flex rounded-full bg-muted p-1">
          {(Object.keys(RANGES) as Range[]).map(option => (
            <button
              key={option}
              type="button"
              aria-pressed={range === option}
              onClick={() => setRange(option)}
              className={cn(
                "h-8 rounded-full px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                range === option ? "bg-card font-medium shadow-sm" : "text-muted-foreground"
              )}
            >
              {RANGES[option].label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 flex gap-3">
        <div aria-hidden className="relative h-48 w-8 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
          {ticks.map(tick => (
            <span key={tick} className="absolute right-0 -translate-y-1/2" style={{ bottom: `calc(${(tick / max) * 100}% - 0.5em)`, transform: "translateY(50%)" }}>
              {isYear ? tick : Math.round(tick)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-48">
            {ticks.map(tick => (
              <div key={tick} aria-hidden className="absolute inset-x-0 border-t border-border" style={{ bottom: `${(tick / max) * 100}%` }} />
            ))}
            {goal !== null && (
              <div aria-hidden className="absolute inset-x-0 z-10 border-t-[1.5px] border-dashed border-muted-foreground" style={{ bottom: `${(goal / max) * 100}%` }}>
                <span className="absolute -top-5 right-0 bg-card pl-1 text-xs text-muted-foreground">Meta, {goal} min</span>
              </div>
            )}
            <ol className="absolute inset-0 flex items-end gap-0.5">
              {bars.map(bar => (
                <li key={bar.key} className="relative flex h-full flex-1 items-end justify-center">
                  <div
                    tabIndex={0}
                    aria-label={`${bar.name}: ${formatValue(bar.value)}`}
                    onPointerEnter={() => setActive(bar.key)}
                    onPointerLeave={() => setActive(null)}
                    onFocus={() => setActive(bar.key)}
                    onBlur={() => setActive(null)}
                    className="group flex h-full w-full items-end justify-center rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div
                      className={cn("w-full max-w-6 rounded-t bg-foreground transition-opacity", active && active !== bar.key && "opacity-40")}
                      style={{ height: `${(bar.value / max) * 100}%`, minHeight: bar.value > 0 ? 2 : 0 }}
                    />
                  </div>
                  {active === bar.key && (
                    <div role="tooltip" className="pointer-events-none absolute bottom-full z-20 mb-2 whitespace-nowrap rounded-xl bg-popover px-3 py-2 text-sm shadow-lg ring-1 ring-border">
                      <span className="block font-medium tabular-nums">{formatValue(bar.value)}</span>
                      <span className="block text-xs text-muted-foreground first-letter:uppercase">{bar.name}</span>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </div>
          <ol aria-hidden className="mt-2 flex gap-0.5 text-xs capitalize text-muted-foreground">
            {bars.map(bar => <li key={bar.key} className="flex-1 overflow-visible whitespace-nowrap text-center">{bar.label}</li>)}
          </ol>
        </div>
      </div>

      <details className="mt-5 text-sm">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Ver como tabla</summary>
        <table className="mt-3 w-full max-w-sm">
          <thead>
            <tr className="text-left text-muted-foreground"><th className="py-1 font-normal">{isYear ? "Mes" : "Día"}</th><th className="py-1 text-right font-normal">Tiempo ({unit})</th></tr>
          </thead>
          <tbody>
            {bars.map(bar => (
              <tr key={bar.key} className="border-t border-border">
                <td className="py-1 first-letter:uppercase">{bar.name}</td>
                <td className="py-1 text-right tabular-nums">{formatValue(bar.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
};

const BibleProgress = ({ chaptersRead }: { chaptersRead: string[] }) => {
  const read = new Set(chaptersRead);
  const sections = BIBLE_SECTIONS.map(section => {
    const total = section.books.reduce((sum, book) => sum + book.chapters, 0);
    const done = section.books.reduce((sum, book) =>
      sum + Array.from({ length: book.chapters }, (_, index) => `${book.id}.${index + 1}`).filter(id => read.has(id)).length, 0);
    return { name: section.name, total, done };
  });
  const total = sections.reduce((sum, section) => sum + section.total, 0);
  const done = sections.reduce((sum, section) => sum + section.done, 0);

  return (
    <section className="surface">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-medium">La Biblia</h2>
        <Link to="/bible/read" className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">Seguir leyendo</Link>
      </div>
      <p className="mt-4 flex items-baseline gap-2">
        <span className="text-5xl font-medium tracking-tight">{Math.floor((done / total) * 100)}%</span>
        <span className="text-muted-foreground">{done} de {total} capítulos</span>
      </p>
      <ul className="mt-6 space-y-3">
        {sections.map(section => (
          <li key={section.name} className="text-sm">
            <span className="flex justify-between gap-4">
              <span>{section.name}</span>
              <span className="tabular-nums text-muted-foreground">{section.done}/{section.total}</span>
            </span>
            <Meter value={(section.done / section.total) * 100} />
          </li>
        ))}
      </ul>
      {done === 0 && <p className="mt-5 text-sm text-muted-foreground">Al terminar un capítulo, márcalo como leído o pasa al siguiente: así se va llenando.</p>}
    </section>
  );
};

export default StatsPage;
