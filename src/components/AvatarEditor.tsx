import { useRef, type ChangeEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { PersonAvatar } from "@/components/PersonAvatar";
import { Button } from "@/components/ui/button";
import type { Profile } from "@/hooks/useProfile";
import { userAPI } from "@/services/api";

const MAX_BYTES = 10 * 1024 * 1024;

/** The user's photo, with the buttons to change it or take it off */
export const AvatarEditor = ({ profile }: { profile: Profile }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (photo: File | null) => (photo ? userAPI.setAvatar(photo) : userAPI.removeAvatar()),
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

  return (
    <div className="flex shrink-0 flex-col items-center gap-1 self-start">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={save.isPending}
        aria-label={profile.avatar ? "Cambiar tu foto" : "Añadir una foto"}
        className="relative rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
      >
        <PersonAvatar name={profile.username} url={profile.avatar} className="h-24 w-24 bg-ink text-3xl text-brand dark:bg-muted" />
        <span className="absolute -bottom-1 -right-1 flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground ring-4 ring-card">
          {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
        </span>
      </button>
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleChange} className="hidden" />
      {profile.avatar && (
        <Button variant="ghost" size="sm" disabled={save.isPending} onClick={() => save.mutate(null)}>Quitar foto</Button>
      )}
    </div>
  );
};
