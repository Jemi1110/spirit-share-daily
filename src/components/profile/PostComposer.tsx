import { useState, type FormEvent } from "react";
import { AudienceMenu } from "@/components/AudienceMenu";
import { PersonAvatar } from "@/components/PersonAvatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { Profile } from "@/hooks/useProfile";
import { usePostMutations } from "@/hooks/usePosts";
import type { Audience } from "@/utils/audience";

/** A few words for the user's people */
export const PostComposer = ({ profile }: { profile: Profile }) => {
  const [content, setContent] = useState("");
  const [visibility, setVisibility] = useState<Audience>("friends");
  const { create } = usePostMutations();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate({ content: content.trim(), visibility }, { onSuccess: () => setContent("") });
  };

  return (
    <form onSubmit={handleSubmit} aria-label="Nueva publicación" className="surface space-y-4">
      <div className="flex gap-4">
        <PersonAvatar name={profile.username} url={profile.avatar} className="h-11 w-11" />
        <Textarea
          aria-label="¿Qué quieres contar?"
          placeholder="¿Qué quieres contar?"
          value={content}
          onChange={event => setContent(event.target.value)}
          maxLength={2000}
          rows={2}
        />
      </div>
      <div className="flex justify-end gap-2">
        <AudienceMenu value={visibility} onChange={setVisibility} />
        <Button type="submit" size="sm" disabled={!content.trim() || create.isPending}>Publicar</Button>
      </div>
    </form>
  );
};
