/** What reading together looks like: a passage with other people's notes beside it */
export const MarginNotesDemo = () => (
  <figure
    aria-label="Ejemplo de una página con notas al margen"
    className="grid gap-6 rounded-3xl bg-card p-6 text-left text-card-foreground shadow-2xl shadow-ink/10 sm:grid-cols-[1.6fr_1fr] sm:p-10"
  >
    <blockquote className="font-serif text-2xl leading-relaxed sm:text-3xl sm:leading-relaxed">
      Jehová es mi pastor; nada me faltará. En lugares de delicados pastos me hará yacer:{" "}
      <span className="marker">junto a aguas de reposo</span> me pastoreará. Confortará mi alma.
      <cite className="mt-4 block font-sans text-sm not-italic text-muted-foreground">Salmo 23</cite>
    </blockquote>
    <div className="flex flex-col justify-center gap-3 text-sm">
      <p className="rounded-2xl bg-muted p-4"><span className="font-medium">Marta</span><br />Justo lo que necesitaba leer hoy.</p>
      <p className="rounded-2xl bg-ink p-4 text-paper dark:bg-muted sm:ml-6"><span className="font-medium text-brand">Luis</span><br />¿Lo comentamos el jueves?</p>
    </div>
  </figure>
);
