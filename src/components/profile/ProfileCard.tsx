import type { ReactNode } from "react";
import { Feather } from "lucide-react";
import { PersonAvatar } from "@/components/PersonAvatar";
import { cn } from "@/lib/utils";

export const avatarClass = "h-28 w-28 bg-ink text-3xl text-brand ring-4 ring-card dark:bg-muted";

interface ProfileCardProps {
  person: { username: string; bio?: string; avatar?: string | null; banner?: string | null; favorite_author?: string };
  /** What replaces the photo when it can be changed */
  avatar?: ReactNode;
  bannerActions?: ReactNode;
  /** What can be done, under the name */
  children?: ReactNode;
}

/** Who someone is, with the picture they chose behind their photo */
export const ProfileCard = ({ person, avatar, bannerActions, children }: ProfileCardProps) => (
  <section aria-label="Sobre esta persona" className="surface overflow-hidden p-0">
    <div className="relative aspect-[5/2] bg-brand">
      {person.banner && <img src={person.banner} alt="" className="h-full w-full object-cover" />}
      {bannerActions}
    </div>
    <div className="relative -mt-14 flex flex-col items-center px-6 pb-6 text-center">
      {avatar || <PersonAvatar name={person.username} url={person.avatar} className={avatarClass} />}
      <h1 className="mt-3 max-w-full break-words text-2xl font-medium tracking-tight">{person.username}</h1>
      {children && <div className="mt-4 empty:hidden">{children}</div>}
      {(person.bio || person.favorite_author) && (
        <div className="mt-6 w-full space-y-4 border-t border-border pt-5 text-left">
          {person.bio && <p className="whitespace-pre-wrap break-words">{person.bio}</p>}
          {person.favorite_author && (
            <p className="flex items-start gap-3 text-sm">
              <Feather aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 break-words"><span className="text-muted-foreground">Autor favorito:</span> <span className="font-medium">{person.favorite_author}</span></span>
            </p>
          )}
        </div>
      )}
    </div>
  </section>
);

/** Days in a row reading what they set out to */
export const StreakCard = ({ title, streak }: { title: string; streak: number }) => (
  <section aria-label={title} className={cn("flex items-end justify-between gap-4", streak > 0 ? "surface-brand" : "surface")}>
    <div>
      <h2 className="font-medium">{title}</h2>
      <p className="mt-1 text-sm">{streak === 1 ? "día cumplido" : "días seguidos"}</p>
    </div>
    <span className="font-dots text-6xl leading-none">{streak}</span>
  </section>
);
