import { useId, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LogOut, Pencil } from "lucide-react";
import { toast } from "sonner";
import { AvatarEditor } from "@/components/AvatarEditor";
import Layout from "@/components/Layout";
import { SharedEntries } from "@/components/SharedEntries";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLogout } from "@/hooks/useLogout";
import { useProfile, type Profile as ProfileData } from "@/hooks/useProfile";
import { useReadingSummary } from "@/hooks/useReadingTime";
import { cn } from "@/lib/utils";
import { userAPI } from "@/services/api";

const Profile = () => {
  const logout = useLogout();
  const { data: profile, isError, refetch } = useProfile();
  const { data: summary } = useReadingSummary();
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

  return (
    <Layout>
      <div className="space-y-10">
        <section className="grid gap-4 md:grid-cols-[2fr_1fr]">
          <div className="surface flex flex-col gap-6 sm:flex-row sm:items-center sm:p-8">
            <AvatarEditor profile={profile} />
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

        <SharedEntries userId={profile.id} isOwn />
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
