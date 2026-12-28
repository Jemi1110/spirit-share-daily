import { useId, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ActivityList } from "@/components/ActivityList";
import Layout from "@/components/Layout";
import { FriendsCard } from "@/components/profile/FriendsCard";
import { AvatarEditor, BannerEditor } from "@/components/profile/PictureEditors";
import { OwnPinnedBooks } from "@/components/profile/PinnedBooks";
import { PostComposer } from "@/components/profile/PostComposer";
import { ProfileCard } from "@/components/profile/ProfileCard";
import { ProfileNav } from "@/components/ProfileNav";
import { ReadingToday } from "@/components/ReadingToday";
import { SharedEntries } from "@/components/SharedEntries";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { usePostMutations } from "@/hooks/usePosts";
import { useProfile, type Profile as ProfileData } from "@/hooks/useProfile";
import { useActivity } from "@/hooks/useSocial";
import { userAPI } from "@/services/api";

const Profile = () => {
  const { data: profile, isError, refetch } = useProfile();
  const { data: activity } = useActivity(profile?.id, !!profile?.id);
  const { remove } = usePostMutations();
  const [searchParams, setSearchParams] = useSearchParams();
  // In the address, so the account menu can open it from any page
  const isEditing = searchParams.has("editar");
  const setIsEditing = (value: boolean) => setSearchParams(value ? { editar: "1" } : {}, { replace: true });
  const deletePost = (id: string) => {
    if (window.confirm("¿Eliminar esta publicación? No se puede deshacer.")) remove.mutate(id);
  };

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

  return (
    <Layout>
      <div className="space-y-10">
        <ProfileNav />
        <div className="grid items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <div className="min-w-0 space-y-4">
            <ProfileCard person={profile} avatar={<AvatarEditor profile={profile} />} bannerActions={<BannerEditor profile={profile} />}>
              <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}><Pencil />Editar perfil</Button>
            </ProfileCard>
            <FriendsCard />
          </div>
          <div className="min-w-0 space-y-4">
            <OwnPinnedBooks />
            <ReadingToday />
            <PostComposer profile={profile} />
            {activity && activity.length > 0 && (
              <section aria-labelledby="own-activity" className="space-y-4 pt-4">
                <div>
                  <h2 id="own-activity" className="text-xl font-medium tracking-tight">Tu actividad</h2>
                  <p className="text-sm text-muted-foreground">Tú la ves completa. Los demás solo ven lo que compartes con ellos.</p>
                </div>
                <ActivityList events={activity} onDeletePost={deletePost} />
              </section>
            )}
            <div className="pt-4"><SharedEntries userId={profile.id} isOwn /></div>
          </div>
        </div>
      </div>

      <Dialog open={isEditing} onOpenChange={setIsEditing}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto" aria-describedby={undefined}>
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
  const [favoriteAuthor, setFavoriteAuthor] = useState(profile.favorite_author || "");
  const [emailNotices, setEmailNotices] = useState(profile.email_notices);
  const save = useMutation({
    mutationFn: () => userAPI.updateProfile({ username, email, bio, favorite_author: favoriteAuthor, email_notices: emailNotices }),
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
        <Textarea id={`${id}-bio`} value={bio} onChange={event => setBio(event.target.value)} rows={4} maxLength={500} />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${id}-author`}>Autor favorito</Label>
        <Input id={`${id}-author`} value={favoriteAuthor} onChange={event => setFavoriteAuthor(event.target.value)} maxLength={120} />
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id={`${id}-notices`} checked={emailNotices} onCheckedChange={value => setEmailNotices(value === true)} />
        <Label htmlFor={`${id}-notices`}>Avisarme por correo de las reuniones de mis grupos</Label>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
        <Button type="submit" disabled={save.isPending}>Guardar cambios</Button>
      </div>
    </form>
  );
};

export default Profile;
