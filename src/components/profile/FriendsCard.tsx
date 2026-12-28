import { Link } from "react-router-dom";
import { PersonAvatar } from "@/components/PersonAvatar";
import { Button } from "@/components/ui/button";
import { useFriends } from "@/hooks/useSocial";

const MAX_FRIENDS = 5;

export const FriendsCard = () => {
  const { data } = useFriends();
  if (!data) return null;
  const { friends } = data;
  return (
    <section aria-labelledby="friends" className="surface">
      <div className="flex items-center justify-between gap-4">
        <h2 id="friends" className="font-medium">Amigos <span className="font-normal text-muted-foreground">{friends.length}</span></h2>
        <Button variant="ghost" size="sm" asChild className="-mr-3"><Link to="/friends">{friends.length ? "Ver todos" : "Añadir"}</Link></Button>
      </div>
      {friends.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Añade amigos para leer juntos y animarse.</p>
      ) : (
        <ul className="mt-4 grid grid-cols-5 gap-2">
          {friends.slice(0, MAX_FRIENDS).map(({ id, user }) => (
            <li key={id} className="flex justify-center">
              <Link to={`/people/${user.id}`} aria-label={user.username} title={user.username} className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <PersonAvatar name={user.username} url={user.avatar} className="h-12 w-12" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
