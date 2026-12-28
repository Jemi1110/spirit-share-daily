import { useRef, type ChangeEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { PersonAvatar } from "@/components/PersonAvatar";
import { avatarClass } from "@/components/profile/ProfileCard";
import { Button } from "@/components/ui/button";
import type { Profile } from "@/hooks/useProfile";
import { cn } from "@/lib/utils";
import { userAPI, type ProfilePicture } from "@/services/api";

const MAX_BYTES = 10 * 1024 * 1024;

const badgeClass = "flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground ring-4 ring-card";

/** Changes or takes off the user's photo or the picture behind it */
const usePicture = (kind: ProfilePicture) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (photo: File | null) => (photo ? userAPI.setPicture(kind, photo) : userAPI.removePicture(kind)),
    onSuccess: () => {
      // Not awaited: the photo appears next to everything the user has written
      queryClient.invalidateQueries();
    },
    onError: () => toast.error("No se pudo guardar la foto", { description: "Prueba con otra imagen JPG, PNG o WebP." }),
  });

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const photo = event.target.files?.[0];
    event.target.value = ""; // So the same photo can be chosen again
    if (!photo) return;
    if (photo.size > MAX_BYTES) {
      toast.error("La foto es demasiado grande", { description: "Elige una de menos de 10 MB." });
      return;
    }
    save.mutate(photo);
  };

  return {
    choose: () => inputRef.current?.click(),
    remove: () => save.mutate(null),
    isSaving: save.isPending,
    input: <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleChange} className="hidden" />,
  };
};

const CameraIcon = ({ isSaving }: { isSaving: boolean }) =>
  (isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />);

/** The user's photo, with the buttons to change it or take it off */
export const AvatarEditor = ({ profile }: { profile: Profile }) => {
  const { choose, remove, isSaving, input } = usePicture("avatar");
  return (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={choose}
        disabled={isSaving}
        aria-label={profile.avatar ? "Cambiar tu foto" : "Añadir una foto"}
        className="relative rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
      >
        <PersonAvatar name={profile.username} url={profile.avatar} className={avatarClass} />
        <span className={cn(badgeClass, "absolute -bottom-1 -right-1")}><CameraIcon isSaving={isSaving} /></span>
      </button>
      {input}
      {profile.avatar && <Button variant="ghost" size="sm" disabled={isSaving} onClick={remove}>Quitar foto</Button>}
    </div>
  );
};

/** The buttons over the picture behind the photo */
export const BannerEditor = ({ profile }: { profile: Profile }) => {
  const { choose, remove, isSaving, input } = usePicture("banner");
  const buttonClass = "h-9 w-9 rounded-full bg-ink text-paper hover:bg-ink/80";
  return (
    <div className="absolute right-3 top-3 flex gap-2">
      {profile.banner && (
        <Button size="icon" className={buttonClass} disabled={isSaving} onClick={remove} aria-label="Quitar la portada" title="Quitar la portada"><X /></Button>
      )}
      <Button size="icon" className={buttonClass} disabled={isSaving} onClick={choose} aria-label="Cambiar la portada" title="Cambiar la portada">
        <CameraIcon isSaving={isSaving} />
      </Button>
      {input}
    </div>
  );
};
