import { useState } from "react";
import { cn } from "@/lib/utils";

// The Reina-Valera of 1909. The people are made up
const PASSAGE = [
  {
    before: "Jehová es mi pastor; ",
    phrase: "nada me faltará",
    after: ". En lugares de delicados pastos me hará yacer: ",
    notes: [
      { name: "Sara", text: "Lo subrayé la semana que perdí el trabajo." },
      { name: "Marta", text: "Gracias por contarlo. Oramos por ti 🙏" },
    ],
  },
  {
    before: "",
    phrase: "junto a aguas de reposo",
    after: " me pastoreará. ",
    notes: [
      { name: "Marta", text: "Justo lo que necesitaba leer hoy." },
      { name: "Luis", text: "¿Lo comentamos el jueves?" },
    ],
  },
  {
    before: "",
    phrase: "Confortará mi alma",
    after: ".",
    notes: [
      { name: "Luis", text: "¿Cómo lo traduce tu versión?" },
      { name: "Sara", text: "La mía dice «restaura»." },
    ],
  },
];

/** What reading together looks like: choosing an underlined phrase shows what others wrote about it */
export const MarginNotesDemo = () => {
  const [active, setActive] = useState(1);
  return (
    <figure
      aria-label="Ejemplo de una página con notas al margen"
      className="rounded-3xl bg-card p-6 text-left text-card-foreground shadow-2xl shadow-ink/10 sm:p-10"
    >
      <div className="grid gap-6 sm:grid-cols-[1.6fr_1fr] sm:gap-8">
        <blockquote className="font-serif text-2xl leading-relaxed sm:text-3xl sm:leading-relaxed">
          {PASSAGE.map(({ before, phrase, after }, index) => (
            <span key={phrase}>
              {before}
              {/* Not a <button>: those can't break across lines */}
              <span
                role="button"
                tabIndex={0}
                aria-pressed={active === index}
                onClick={() => setActive(index)}
                onKeyDown={event => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  setActive(index);
                }}
                className={cn(
                  "cursor-pointer rounded-[0.12em] box-decoration-clone px-[0.14em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active === index ? "bg-brand text-ink" : "bg-brand/30 hover:bg-brand/60 dark:bg-brand/20 dark:hover:bg-brand/35"
                )}
              >
                {phrase}
              </span>
              {after}
            </span>
          ))}
          <cite className="mt-4 block font-sans text-sm not-italic text-muted-foreground">Salmo 23</cite>
        </blockquote>
        <div aria-live="polite" className="flex min-h-48 flex-col justify-center gap-3 text-sm">
          {PASSAGE[active].notes.map(({ name, text }, index) => (
            <p
              key={`${active}-${name}`}
              className={cn(
                "animate-ink-in rounded-2xl p-4 motion-reduce:animate-none",
                index === 0 ? "bg-muted" : "bg-ink text-paper dark:bg-muted sm:ml-6"
              )}
            >
              <span className={cn("font-medium", index > 0 && "text-brand")}>{name}</span><br />
              {text}
            </p>
          ))}
        </div>
      </div>
      <figcaption className="mt-6 border-t border-border pt-4 text-sm text-muted-foreground">
        Pruébalo: toca otra frase subrayada para ver sus notas.
      </figcaption>
    </figure>
  );
};
