import type { ReactNode } from "react";
import { ArrowRight, Bell, Check, Globe, Lock, Users } from "lucide-react";
import { Link, Navigate } from "react-router-dom";
import { Logo } from "@/components/Logo";
import { MarginNotesDemo } from "@/components/MarginNotesDemo";
import { PersonAvatar } from "@/components/PersonAvatar";
import { TopBar } from "@/components/TopBar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getToken } from "@/services/api";

// "In the beginning was the Word"
const GREEK_WORDS = ["Ἐν", "ἀρχῇ", "ἦν", "ὁ", "λόγος"];

const TOP_LINKS = [
  { label: "La Biblia", to: "/bible/read" },
  { label: "Comunidad", to: "/community" },
];
const FOOTER_LINKS = [...TOP_LINKS, { label: "Iniciar sesión", to: "/auth" }, { label: "Créditos y derechos", to: "/credits" }];

const Index = () => {
  if (getToken()) return <Navigate to="/feed" replace />;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopBar>
        <Logo className="justify-self-start" />
        <nav aria-label="Principal" className="hidden md:flex">
          {TOP_LINKS.map(({ label, to }) => (
            <Link key={to} to={to} className="rounded px-4 py-2 text-[15px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-1 justify-self-end">
          <Button variant="ghost" className="px-3 sm:px-5" asChild><Link to="/auth">Iniciar sesión</Link></Button>
          <Button className="hidden sm:inline-flex" asChild><Link to="/auth?modo=registro">Crear cuenta</Link></Button>
        </div>
      </TopBar>

      <main className="mx-auto max-w-6xl space-y-20 px-4 pb-20 pt-8 sm:px-8 sm:pt-14 lg:space-y-28">
        <section>
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="text-balance text-5xl font-medium leading-[1.12] tracking-tighter sm:text-7xl sm:leading-[1.12]">
              {/* Above the marker, which is taller than its line */}
              <span className="relative z-10">El mismo libro.</span><br />
              <span className="marker font-serif font-normal italic tracking-tight">Las notas de todos.</span>
            </h1>
            <p className="mx-auto mt-7 max-w-lg text-pretty text-lg text-muted-foreground">
              Lee la Biblia y tus libros con tu grupo. Subrayen juntos, cada quien a su ritmo.
            </p>
            <Actions className="mt-8" />
          </div>
          <div className="mx-auto mt-12 max-w-4xl sm:mt-14"><MarginNotesDemo /></div>
        </section>

        <section aria-labelledby="features">
          <h2 id="features" className="max-w-xl text-balance text-3xl font-medium tracking-tight sm:text-5xl">
            Leer solo cuesta. Acompañado, menos.
          </h2>
          <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-6">
            <Feature
              title="Ve al texto original"
              text="Toca un versículo para ver sus palabras en griego o hebreo y qué significan. También puedes ver en el mapa los lugares del capítulo."
              className="surface-ink md:col-span-2 lg:col-span-4"
              textClassName="text-paper/75"
            >
              <div>
                <p lang="grc" className="flex flex-wrap gap-x-3 gap-y-2 text-4xl sm:text-6xl">
                  {GREEK_WORDS.map(word => <span key={word} className={word === "λόγος" ? "marker" : "text-paper/60"}>{word}</span>)}
                </p>
                <p className="mt-5 text-paper/75"><span className="font-medium text-paper">Logos:</span> palabra, mensaje. Juan 1:1</p>
              </div>
            </Feature>

            <Feature
              title="Tú decides quién lo ve"
              text="Elige, en cada subrayado, con quién lo compartes."
              className="surface md:col-span-2 lg:col-span-2"
            >
              <ul className="space-y-2 text-sm font-medium">
                {[
                  { name: "Solo yo", Icon: Lock },
                  { name: "Mi grupo", Icon: Users },
                  { name: "Todos los lectores", Icon: Globe },
                ].map(({ name, Icon }, index) => (
                  <li key={name} className={cn("flex items-center gap-3 rounded-2xl px-4 py-3", index === 1 ? "bg-brand text-ink" : "bg-muted")}>
                    <Icon className="h-4 w-4" />{name}
                    {index === 1 && <Check className="ml-auto h-4 w-4" />}
                  </li>
                ))}
              </ul>
            </Feature>

            <Feature
              title="Anímense a no faltar"
              text="Marca tu devocional del día y recuérdaselo a quien le falte."
              className="surface lg:col-span-2"
            >
              <ul className="divide-y divide-border text-sm">
                {["Marta", "Luis"].map((name, index) => (
                  <li key={name} className="flex min-h-14 items-center gap-3">
                    <PersonAvatar name={name} />
                    <span className="flex-1 font-medium">{name}</span>
                    {index === 0
                      ? <span className="flex items-center gap-1.5 text-muted-foreground"><Check className="h-4 w-4" />Lo hizo</span>
                      : <span className="flex items-center gap-1.5 rounded-full border border-input px-3 py-1.5 font-medium"><Bell className="h-4 w-4" />Recordarle</span>}
                  </li>
                ))}
              </ul>
            </Feature>

            <Feature
              title="Avancen en grupo"
              text="Sube un libro en EPUB, comparte un enlace y vean por dónde va cada uno."
              className="surface lg:col-span-2"
            >
              <ul className="space-y-4 text-sm">
                {[{ name: "Marta", percentage: 72 }, { name: "Luis", percentage: 58 }, { name: "Sara", percentage: 34 }].map(({ name, percentage }) => (
                  <li key={name} className="flex items-center gap-3">
                    <span className="w-12">{name}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full rounded-full bg-foreground" style={{ width: `${percentage}%` }} />
                    </span>
                    <span className="w-9 text-right tabular-nums text-muted-foreground">{percentage}%</span>
                  </li>
                ))}
              </ul>
            </Feature>

            <Feature
              title="Un poco cada día"
              text="Ponte una meta en minutos, o una fecha para terminar el libro, y mantén tu racha."
              className="surface-brand md:col-span-2 lg:col-span-2"
            >
              <p className="flex items-end gap-3">
                <span className="font-dots text-8xl leading-none">12</span>
                <span className="pb-2 font-medium">días de racha</span>
              </p>
            </Feature>
          </div>
        </section>

        <section className="py-4 text-center sm:py-10">
          <h2 className="mx-auto max-w-2xl text-balance font-serif text-5xl leading-[1.15] sm:text-7xl sm:leading-[1.15]">
            <span className="relative z-10">Empieza hoy, con</span><br />
            <span className="marker italic">un capítulo.</span>
          </h2>
          <Actions className="mt-9" />
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-4 border-t border-border px-4 py-8 sm:px-8">
        <Logo />
        <nav aria-label="Pie de página" className="-mx-2 flex flex-wrap text-sm">
          {FOOTER_LINKS.map(({ label, to }) => (
            <Link key={to} to={to} className="rounded px-2 py-2 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{label}</Link>
          ))}
        </nav>
      </footer>
    </div>
  );
};

const Actions = ({ className }: { className: string }) => (
  <div className={cn("flex flex-col items-center justify-center gap-2 sm:flex-row", className)}>
    <Button size="lg" asChild><Link to="/auth?modo=registro">Crear mi cuenta</Link></Button>
    <Button size="lg" variant="ghost" asChild><Link to="/bible/read">Leer la Biblia sin cuenta<ArrowRight /></Link></Button>
  </div>
);

interface FeatureProps {
  title: string;
  text: string;
  className: string;
  textClassName?: string;
  /** A small drawing of it, only to look at */
  children: ReactNode;
}

const Feature = ({ title, text, className, textClassName, children }: FeatureProps) => (
  <article className={cn("flex min-w-0 flex-col justify-between gap-12 sm:p-8", className)}>
    <div aria-hidden>{children}</div>
    <div>
      <h3 className="text-xl font-medium">{title}</h3>
      <p className={cn("mt-2 max-w-prose text-pretty", textClassName || (className.includes("surface-brand") ? "text-ink" : "text-muted-foreground"))}>{text}</p>
    </div>
  </article>
);

export default Index;
