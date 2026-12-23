import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { usePrayers } from "@/hooks/usePrayers";
import { useWritings } from "@/hooks/useWritings";
import { postAPI } from "@/services/api";
import { formatDate, plural } from "@/utils/format";

interface Post {
  id: string;
  content: string;
  created_at: string;
  user: { id: number };
}

interface Entry {
  id: string;
  title?: string;
  text: string;
  date: string;
  detail?: string;
  href?: string;
}

/** What someone has written for the community: devotionals, articles and prayer requests */
export const SharedEntries = ({ userId, isOwn }: { userId: number; isOwn?: boolean }) => {
  const { data: devotionals = [] } = useWritings("devotionals");
  const { data: articles = [] } = useWritings("blog");
  const { data: prayers = [] } = usePrayers();
  const { data: posts = [] } = useQuery({
    queryKey: ["posts"],
    queryFn: () => postAPI.getAll() as Promise<Post[]>,
  });
  const [tabIndex, setTabIndex] = useState(0);

  const isTheirs = (item: { user: { id: number } }) => item.user.id === userId;
  const tabs: { label: string; empty: string; entries: Entry[] }[] = [
    {
      label: "Devocionales",
      empty: isOwn ? "Aquí verás los devocionales que escribas." : "Aún no ha escrito devocionales.",
      entries: devotionals.filter(isTheirs).map(item => ({ ...item, text: item.content, date: item.created_at, href: `/devotionals/${item.id}` })),
    },
    {
      label: "Artículos",
      empty: isOwn ? "Aquí verás los artículos que publiques en el blog." : "Aún no ha publicado artículos.",
      entries: articles.filter(isTheirs).map(item => ({ ...item, text: item.content, date: item.created_at, href: `/blog/${item.id}` })),
    },
    {
      label: "Peticiones",
      empty: isOwn ? "Aquí verás tus peticiones de oración." : "No tiene peticiones de oración.",
      entries: prayers.filter(isTheirs).map(item => ({
        ...item,
        text: item.description,
        date: item.created_at,
        detail: plural(item.prayer_count, "persona oró", "personas oraron"),
      })),
    },
    {
      label: "Publicaciones",
      empty: "",
      entries: posts.filter(isTheirs).map(item => ({ id: item.id, text: item.content, date: item.created_at })),
    },
  ].filter(tab => tab.label !== "Publicaciones" || tab.entries.length > 0); // Nothing in the app creates them any more
  const tab = tabs[tabIndex] || tabs[0];

  return (
    <section className="space-y-5">
      <div role="group" aria-label={isOwn ? "Lo que has compartido" : "Lo que ha compartido"} className="flex flex-wrap gap-2">
        {tabs.map(({ label, entries }, index) => (
          <Button
            key={label}
            variant={label === tab.label ? "default" : "outline"}
            size="sm"
            aria-pressed={label === tab.label}
            onClick={() => setTabIndex(index)}
          >
            {label} {entries.length}
          </Button>
        ))}
      </div>

      {tab.entries.length === 0 && <p className="text-muted-foreground">{tab.empty}</p>}
      <ul className="grid gap-4 md:grid-cols-2">
        {tab.entries.map(entry => (
          <li key={entry.id} className="surface relative flex flex-col">
            {entry.title && (
              <h3 className="break-words text-lg font-medium">
                {entry.href
                  ? <Link to={entry.href} className="after:absolute after:inset-0 after:rounded-3xl hover:underline focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring">{entry.title}</Link>
                  : entry.title}
              </h3>
            )}
            {entry.text && <p className="mb-5 mt-2 line-clamp-3 break-words text-muted-foreground">{entry.text}</p>}
            <p className="mt-auto text-sm text-muted-foreground">{[formatDate(entry.date), entry.detail].filter(Boolean).join(", ")}</p>
          </li>
        ))}
      </ul>
    </section>
  );
};
