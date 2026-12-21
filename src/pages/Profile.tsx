import { useId, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, Pencil } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLogout } from "@/hooks/useLogout";
import { usePrayers } from "@/hooks/usePrayers";
import { useProfile, type Profile as ProfileData } from "@/hooks/useProfile";
import { useReadingSummary } from "@/hooks/useReadingTime";
import { useWritings } from "@/hooks/useWritings";
import { cn } from "@/lib/utils";
import { postAPI, userAPI } from "@/services/api";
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

const Profile = () => {
  const logout = useLogout();
  const { data: profile, isError, refetch } = useProfile();
  const { data: summary } = useReadingSummary();
  const { data: devotionals = [] } = useWritings("devotionals");
  const { data: articles = [] } = useWritings("blog");
  const { data: prayers = [] } = usePrayers();
  const { data: posts = [] } = useQuery({
    queryKey: ["posts"],
    queryFn: () => postAPI.getAll() as Promise<Post[]>,
  });
  const [tabIndex, setTabIndex] = useState(0);
  const [isEditing, setIsEditing] = useState(false);

  if (!profile) {
    return (
      <Layout>
        {isError ? (
          <div className="space-y-3">
            <p>No se pudo cargar tu perfil.</p>
            <Button variant="outline" onClick={() => refetch()}>Intentar otra vez</Button>
          </div>
        ) : <p role="status" className="text-muted-foreground">Cargando tu perfil…</p>}
      </Layout>
    );
  }

  const isMine = (item: { user: { id: number } }) => item.user.id === profile.id;
  const tabs: { label: string; empty: string; entries: Entry[] }[] = [
    {
      label: "Devocionales",
      empty: "Aquí verás los devocionales que escribas.",
      entries: devotionals.filter(isMine).map(item => ({ ...item, text: item.content, date: item.created_at, href: `/devotionals/${item.id}` })),
    },
    {
      label: "Artículos",
      empty: "Aquí verás los artículos que publiques en el blog.",
      entries: articles.filter(isMine).map(item => ({ ...item, text: item.content, date: item.created_at, href: `/blog/${item.id}` })),
    },
    {
      label: "Peticiones",
      empty: "Aquí verás tus peticiones de oración.",
      entries: prayers.filter(isMine).map(item => ({
        ...item,
        text: item.description,
        date: item.created_at,
        detail: plural(item.prayer_count, "persona oró", "personas oraron"),
      })),
    },
    {
      label: "Publicaciones",
      empty: "Aquí verás tus publicaciones.",
      entries: posts.filter(isMine).map(item => ({ id: item.id, text: item.content, date: item.created_at })),
    },
  ].filter(tab => tab.label !== "Publicaciones" || tab.entries.length > 0); // Nothing in the app creates them any more
  const tab = tabs[tabIndex] || tabs[0];

  return (
    <Layout>
      <div className="space-y-10">
        <section className="grid gap-4 md:grid-cols-[2fr_1fr]">
          <div className="surface flex flex-col gap-6 sm:flex-row sm:items-center sm:p-8">
            <span aria-hidden className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-ink text-3xl font-medium uppercase text-brand dark:bg-muted">
              {profile.username.slice(0, 2)}
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="break-words text-3xl font-medium tracking-tight">{profile.username}</h1>
              <p className="break-words text-muted-foreground">{profile.email}</p>
              {profile.bio && <p className="mt-3 max-w-prose whitespace-pre-wrap break-words">{profile.bio}</p>}
              <div className="mt-5 flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}><Pencil />Editar perfil</Button>
                <Button variant="ghost" size="sm" onClick={logout}><LogOut />Cerrar sesión</Button>
              </div>
            </div>
          </div>
          {summary && (
            <div className={cn("flex flex-col justify-between gap-6", summary.streak > 0 ? "surface-brand" : "surface")}>
              <h2 className="font-medium">Tu racha de lectura</h2>
              <p>
                <span className="block font-dots text-7xl leading-none">{summary.streak}</span>
                <span className="mt-2 block text-sm">{summary.streak === 1 ? "día cumplido" : "días seguidos"}</span>
              </p>
            </div>
          )}
        </section>

        <section className="space-y-5">
          <div role="group" aria-label="Lo que has compartido" className="flex flex-wrap gap-2">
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
      </div>

      <Dialog open={isEditing} onOpenChange={setIsEditing}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader><DialogTitle>Editar perfil</DialogTitle></DialogHeader>
          <ProfileForm profile={profile} onClose={() => setIsEditing(false)} />
        </DialogContent>
      </Dialog>
    </Layout>
  );
};

const ProfileForm = ({ profile, onClose }: { profile: ProfileData; onClose: () => void }) => {
  const id = useId();
  const queryClient = useQueryClient();
  const [username, setUsername] = useState(profile.username);
  const [email, setEmail] = useState(profile.email);
  const [bio, setBio] = useState(profile.bio || "");
  const save = useMutation({
    mutationFn: () => userAPI.updateProfile({ username, email, bio }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      onClose();
    },
    onError: () => toast.error("No se pudo guardar. Puede que ese usuario o correo ya exista."),
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor={`${id}-username`}>Nombre de usuario</Label>
        <Input id={`${id}-username`} value={username} onChange={event => setUsername(event.target.value)} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${id}-email`}>Correo</Label>
        <Input id={`${id}-email`} type="email" value={email} onChange={event => setEmail(event.target.value)} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${id}-bio`}>Sobre ti</Label>
        <Textarea id={`${id}-bio`} value={bio} onChange={event => setBio(event.target.value)} rows={4} />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
        <Button type="submit" disabled={save.isPending}>Guardar cambios</Button>
      </div>
    </form>
  );
};

export default Profile;
