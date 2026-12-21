import { useState, type ChangeEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Trash2 } from "lucide-react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { EmptyState } from "@/components/EmptyState";
import Layout from "@/components/Layout";
import { LibraryShelf, UploadButton, type LibraryDocument } from "@/components/LibraryShelf";
import { PageHeader } from "@/components/PageHeader";
import { colorVar } from "@/components/reader/colors";
import { Button } from "@/components/ui/button";
import { getBiblePosition, getPassagePath, getUploadedBibleId, useBibleVersions, useChaptersRead } from "@/hooks/useBible";
import { HIGHLIGHT_CATEGORIES, useBibleHighlights } from "@/hooks/useBibleHighlights";
import { useProfile } from "@/hooks/useProfile";
import { cn } from "@/lib/utils";
import { documentAPI, getToken } from "@/services/api";
import { BIBLE_SECTIONS, isCanonChapter } from "@/utils/bibleCanon";

const TOTAL_CHAPTERS = BIBLE_SECTIONS.flatMap(section => section.books).reduce((sum, book) => sum + book.chapters, 0);
const ALLOWED_EXTENSIONS = /\.(pdf|epub|txt|json|xml)$/i;

const Library = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const view = searchParams.get("vista");
  const { data: profile } = useProfile();
  const { data: documents, isError } = useQuery({
    queryKey: ["documents"],
    queryFn: () => documentAPI.getAll() as Promise<LibraryDocument[]>,
  });
  const { chaptersRead } = useChaptersRead();
  const [isUploading, setIsUploading] = useState(false);

  // The Bible had its own tabs here before
  if (view === "biblia" || view === "buscar") return <Navigate to="/bible/read" replace />;
  const isHighlights = view === "subrayados";

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["documents"] });

  const openDocument = (document: LibraryDocument) => {
    if (document.is_bible) navigate(getPassagePath(getUploadedBibleId(document.id), getBiblePosition().chapterId));
    else navigate(`/collaborative-reader/${document.id}`);
  };

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    if (!ALLOWED_EXTENSIONS.test(file.name)) {
      toast.error("Ese tipo de archivo no se puede abrir. Sube un EPUB, PDF, TXT, o una Biblia en XML o JSON.");
      return;
    }
    const formData = new FormData();
    formData.append("file", file);
    formData.append("name", file.name);
    formData.append("description", "");

    setIsUploading(true);
    try {
      const document = await documentAPI.upload(formData) as LibraryDocument;
      await refresh();
      toast.success(`${file.name} está en tu biblioteca`);
      if (document.is_bible || ["epub", "pdf"].includes(document.file_type)) openDocument(document);
    } catch {
      toast.error("No se pudo subir el archivo. Inténtalo otra vez.");
    } finally {
      setIsUploading(false);
      input.value = "";
    }
  };

  const share = async (document: LibraryDocument) => {
    const email = window.prompt("¿Con quién quieres compartirlo? Escribe su correo:")?.trim();
    if (!email) return;
    try {
      await documentAPI.share(document.id, email);
      await refresh();
      toast.success(`Compartido con ${email}`);
    } catch {
      toast.error("No se pudo compartir. Revisa que esa persona tenga cuenta en Strahan.");
    }
  };

  const remove = async (document: LibraryDocument) => {
    if (!window.confirm(`¿Eliminar «${document.name}»? También se borrarán sus notas. No se puede deshacer.`)) return;
    try {
      await documentAPI.delete(document.id);
      await refresh();
      toast.success("Eliminado");
    } catch {
      toast.error("No se pudo eliminar");
    }
  };

  const position = getBiblePosition();
  const read = chaptersRead.filter(isCanonChapter).length;
  const percent = Math.round((read / TOTAL_CHAPTERS) * 100);

  return (
    <Layout>
      <div className="space-y-8">
        <PageHeader
          title="Biblioteca"
          description="Tus libros y la Biblia, en un solo lugar."
          action={<UploadButton isUploading={isUploading} onUpload={upload} />}
        />

        <Link
          to={getPassagePath(position.bibleId, position.chapterId)}
          className="surface-ink group flex flex-col gap-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:flex-row sm:items-end sm:justify-between sm:p-8"
        >
          <span>
            <span className="block text-sm text-paper/70">La Biblia</span>
            <span className="mt-1 block font-serif text-5xl leading-none sm:text-6xl">{position.reference || "Génesis 1"}</span>
            {getToken() && (
              <span className="mt-4 flex items-center gap-3 text-sm text-paper/70">
                <span aria-hidden className="h-1.5 w-32 overflow-hidden rounded-full bg-paper/15">
                  <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.max(percent, read > 0 ? 2 : 0)}%` }} />
                </span>
                {read === 0 ? "Marca los capítulos que leas para ver tu avance" : `${read} de ${TOTAL_CHAPTERS} capítulos leídos`}
              </span>
            )}
          </span>
          <span className="inline-flex h-11 items-center gap-2 self-start rounded-full bg-brand px-5 font-medium text-ink sm:self-auto">
            {position.reference ? "Seguir leyendo" : "Empezar a leer"}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" />
          </span>
        </Link>

        <div role="group" aria-label="Sección" className="flex gap-2">
          {[{ label: "Mis libros", value: false }, { label: "Subrayados de la Biblia", value: true }].map(tab => (
            <Button
              key={tab.label}
              variant={isHighlights === tab.value ? "default" : "outline"}
              aria-pressed={isHighlights === tab.value}
              onClick={() => setSearchParams(tab.value ? { vista: "subrayados" } : {}, { replace: true })}
            >
              {tab.label}
            </Button>
          ))}
        </div>

        {isHighlights ? <BibleHighlightList /> : (
          <>
            {isError && <p>No se pudieron cargar tus libros. Revisa tu conexión y recarga la página.</p>}
            {!documents && !isError && <p role="status" className="text-muted-foreground">Cargando tus libros…</p>}
            {documents && (
              <LibraryShelf documents={documents} currentUserId={profile?.id} onOpen={openDocument} onShare={share} onDelete={remove} />
            )}
          </>
        )}
      </div>
    </Layout>
  );
};

const BibleHighlightList = () => {
  const { highlights, isError, refetch, remove } = useBibleHighlights();
  const { versions } = useBibleVersions();
  const [category, setCategory] = useState<string | null>(null);

  if (isError) {
    return (
      <div className="space-y-3">
        <p>No se pudieron cargar tus subrayados.</p>
        <Button variant="outline" onClick={() => refetch()}>Intentar otra vez</Button>
      </div>
    );
  }
  if (getToken() && !highlights) return <p role="status" className="text-muted-foreground">Cargando tus subrayados…</p>;
  if (!highlights?.length) {
    return (
      <EmptyState title="Todavía no has subrayado la Biblia" action={<Button asChild><Link to="/bible/read">Abrir la Biblia</Link></Button>}>
        Mientras lees, toca los números de los versículos o selecciona unas palabras para subrayarlas. Los subrayados de tus libros están dentro de cada libro, en «Notas».
      </EmptyState>
    );
  }

  const used = HIGHLIGHT_CATEGORIES.filter(item => highlights.some(highlight => highlight.category === item.id));
  const shown = highlights.filter(highlight => !category || highlight.category === category);

  return (
    <section className="space-y-5">
      <p className="text-muted-foreground">Los tuyos. Al subrayar eliges quién más los ve: solo tú, tu grupo o todos.</p>
      {used.length > 1 && (
        <div role="group" aria-label="Filtrar por tema" className="flex flex-wrap gap-2">
          {[{ id: null, name: "Todos", color: null }, ...used].map(item => (
            <Button key={item.id || "all"} variant={category === item.id ? "default" : "outline"} size="sm" aria-pressed={category === item.id} onClick={() => setCategory(item.id)}>
              {item.color && <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: `hsl(${colorVar(item.color)})` }} />}
              {item.name}
            </Button>
          ))}
        </div>
      )}
      <ul className="grid gap-4 md:grid-cols-2">
        {shown.map(highlight => {
          const version = versions.find(item => item.id === highlight.bible_id);
          const verse = /:(\d+)/.exec(highlight.reference)?.[1];
          return (
            <li key={highlight.id} className="surface relative flex flex-col justify-between gap-5">
              <blockquote className="quote">
                <span className="box-decoration-clone" style={{ backgroundColor: `hsl(${colorVar(highlight.color)} / 0.3)` }}>
                  {highlight.text.replace(/\[\d+\]\s*/g, "")}
                </span>
              </blockquote>
              <div className="flex items-center justify-between gap-3 text-sm">
                <p className="text-muted-foreground">
                  <Link
                    to={getPassagePath(highlight.bible_id, highlight.chapter_id, verse)}
                    className="font-medium text-foreground after:absolute after:inset-0 after:rounded-3xl hover:underline focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
                  >
                    {highlight.reference}
                  </Link>
                  {[version?.abbreviation || version?.name, HIGHLIGHT_CATEGORIES.find(item => item.id === highlight.category)?.name]
                    .filter(Boolean).map(detail => `, ${detail}`)}
                </p>
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn("relative z-10 -mr-2 h-9 w-9")}
                  aria-label={`Quitar el subrayado de ${highlight.reference}`}
                  title="Quitar"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(highlight.id)}
                >
                  <Trash2 />
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default Library;
