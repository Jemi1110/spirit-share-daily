import { Check } from "lucide-react";
import { Link, Navigate } from "react-router-dom";
import { Logo } from "@/components/Logo";
import { MarginNotesDemo } from "@/components/MarginNotesDemo";
import { Button } from "@/components/ui/button";
import { getToken } from "@/services/api";

const Index = () => {
  if (getToken()) return <Navigate to="/feed" replace />;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-8">
        <Logo />
        <Button variant="ghost" asChild><Link to="/auth">Iniciar sesión</Link></Button>
      </header>

      <main className="mx-auto max-w-6xl space-y-20 px-4 pb-24 pt-10 sm:px-8 sm:pt-16 lg:space-y-28">
        <section>
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="text-balance text-5xl font-medium leading-[1.05] tracking-tighter sm:text-7xl">
              El mismo libro.<br />
              <span className="marker font-serif font-normal italic tracking-tight">Las notas de todos.</span>
            </h1>
            <p className="mx-auto mt-7 max-w-lg text-pretty text-lg text-muted-foreground">
              Sube un libro, invita a tu grupo y subrayen juntos, cada quien a su ritmo.
            </p>
            <Button size="lg" className="mt-8" asChild><Link to="/auth?modo=registro">Crear mi cuenta</Link></Button>
          </div>
          <div className="mx-auto mt-14 max-w-4xl"><MarginNotesDemo /></div>
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          <div className="surface-ink flex flex-col justify-between gap-16 p-8">
            <p aria-hidden className="font-dots text-7xl leading-none text-brand">12</p>
            <div>
              <h2 className="text-xl font-medium">Lee un poco cada día</h2>
              <p className="mt-2 text-paper/75">Elige una meta en minutos y mantén tu racha.</p>
            </div>
          </div>
          <div className="surface flex flex-col justify-between gap-16 p-8">
            <ul aria-hidden className="space-y-3 text-sm">
              {["Marta", "Luis", "Sara"].map((name, index) => (
                <li key={name} className="flex items-center gap-3">
                  <span className="w-12">{name}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                    <span className="block h-full rounded-full bg-foreground" style={{ width: `${[72, 58, 34][index]}%` }} />
                  </span>
                </li>
              ))}
            </ul>
            <div>
              <h2 className="text-xl font-medium">Avancen en grupo</h2>
              <p className="mt-2 text-muted-foreground">Comparte un enlace y vean por dónde va cada uno.</p>
            </div>
          </div>
          <div className="surface-brand flex flex-col justify-between gap-16 p-8">
            <p aria-hidden className="inline-flex items-center gap-2 self-start rounded-full bg-ink px-4 py-2 text-sm font-medium text-paper">
              <Check className="h-4 w-4 text-brand" />Vas al día
            </p>
            <div>
              <h2 className="text-xl font-medium">Termina el libro</h2>
              <p className="mt-2">Elige una fecha y sabrás cuánto te toca leer hoy.</p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};

export default Index;
