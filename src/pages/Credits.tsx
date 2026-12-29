import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import Layout from "@/components/Layout";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getLanguageName } from "@/hooks/useBible";
import { externalBibleAPI, type ApiVersionDetails } from "@/services/bibleApi";
import { simplifyName } from "@/utils/bibleCanon";

const FIRST_LANGUAGES = ["Español", "Inglés"];

const OTHER_SOURCES = [
  { name: "API.Bible", url: "https://api.bible", text: "Sirve el texto de las versiones de la Biblia." },
  { name: "Clear Bible, Alignments", url: "https://github.com/Clear-Bible/Alignments", text: "Une cada palabra de la Reina-Valera 1909 con su original en hebreo o griego. Licencia CC BY 4.0, adaptado para Strahan." },
  { name: "Bolls Life", url: "https://bolls.life", text: "Diccionario de las palabras originales." },
  { name: "MyMemory", url: "https://mymemory.translated.net", text: "Traduce el diccionario al español de forma automática." },
];

/** The publisher's notes as plain paragraphs: nothing of their HTML reaches the page */
const getParagraphs = (html = "") => {
  const { body } = new DOMParser().parseFromString(html, "text/html");
  const blocks = body.children.length > 0 ? [...body.children] : [body];
  return blocks.map(block => block.textContent?.replace(/\s+/g, " ").trim()).filter(Boolean);
};

/** Who holds the rights of each Bible and of what else the app uses. The licenses ask for this page */
const Credits = () => {
  const [filter, setFilter] = useState("");
  const { data, isError, refetch } = useQuery({
    queryKey: ["bible-versions-details"],
    queryFn: externalBibleAPI.getBiblesDetails,
    staleTime: Infinity,
  });

  const query = simplifyName(filter);
  const languages = new Map<string, ApiVersionDetails[]>();
  data?.forEach(version => {
    const language = getLanguageName(version.language);
    if (query && !simplifyName(`${version.nameLocal}${version.name}${version.abbreviationLocal}${language}`).includes(query)) return;
    languages.set(language, [...(languages.get(language) || []), version]);
  });
  const rank = (language: string) => (FIRST_LANGUAGES.indexOf(language) + 1) || Infinity;
  const groups = [...languages].sort(([a], [b]) => (rank(a) === rank(b) ? a.localeCompare(b) : rank(a) - rank(b)));

  return (
    <Layout>
      <div className="mx-auto max-w-2xl space-y-10">
        <PageHeader
          title="Créditos y derechos"
          description="Cada traducción de la Biblia pertenece a quien la hizo. Strahan la muestra con su licencia y sin cambiar el texto."
        />

        <section aria-labelledby="credits-bibles" className="space-y-4">
          <h2 id="credits-bibles" className="text-xl font-medium tracking-tight">Versiones de la Biblia</h2>
          <Input
            type="search"
            aria-label="Buscar una versión"
            placeholder="Busca por nombre o idioma"
            value={filter}
            onChange={event => setFilter(event.target.value)}
          />
          {isError ? (
            <div className="space-y-3">
              <p>No se pudieron cargar los derechos de las versiones. Revisa tu conexión.</p>
              <Button variant="outline" onClick={() => refetch()}>Intentar otra vez</Button>
            </div>
          ) : !data ? (
            <p role="status" className="text-muted-foreground">Cargando…</p>
          ) : groups.length === 0 ? (
            <p className="text-muted-foreground">Ninguna versión coincide.</p>
          ) : (
            <div className="divide-y divide-border">
              {groups.map(([language, versions]) => (
                // With a search, what was found is already open
                <details key={`${language}-${!!query}`} open={!!query || language === FIRST_LANGUAGES[0]} className="group">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1 truncate font-medium">{language}</span>
                    <span className="text-sm text-muted-foreground">{versions.length}</span>
                    <ChevronDown aria-hidden className="h-4 w-4 transition-transform group-open:rotate-180" />
                  </summary>
                  <ul className="space-y-6 pb-6 pt-2">
                    {versions.map(version => (
                      <li key={version.id} className="break-words text-sm leading-relaxed text-muted-foreground">
                        <h3 className="font-medium text-foreground">
                          {version.nameLocal || version.name} ({version.abbreviationLocal || version.abbreviation})
                        </h3>
                        {version.copyright && <p>{version.copyright}</p>}
                        {getParagraphs(version.info).map((paragraph, index) => <p key={index} className="mt-1">{paragraph}</p>)}
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="credits-others" className="space-y-4">
          <h2 id="credits-others" className="text-xl font-medium tracking-tight">También usamos</h2>
          <ul className="space-y-4">
            {OTHER_SOURCES.map(source => (
              <li key={source.name} className="text-sm leading-relaxed text-muted-foreground">
                <a href={source.url} target="_blank" rel="noreferrer" className="font-medium text-foreground underline underline-offset-4">{source.name}</a>
                <p>{source.text}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Layout>
  );
};

export default Credits;
