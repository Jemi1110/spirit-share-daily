import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, authAPI } from "@/services/api";

// Only pages of this app: the address could come from someone else's link
const getNextPage = (next: string | null) => (next && /^\/(?![/\\])/.test(next) ? next : "/feed");

const Auth = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const [isSignup, setIsSignup] = useState(searchParams.get("modo") === "registro");
  const [isLoading, setIsLoading] = useState(false);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setIsLoading(true);
    try {
      if (isSignup) {
        await authAPI.register({ username, email, password });
      }
      await authAPI.login(email, password);
      queryClient.clear(); // What the previous account had loaded
      navigate(getNextPage(searchParams.get("next")));
    } catch (error) {
      const isRejected = error instanceof ApiError && error.status < 500;
      if (!isRejected) toast.error("No hay conexión con Strahan. Inténtalo otra vez en un momento.");
      else if (isSignup) toast.error("No se pudo crear la cuenta. Puede que ese usuario o correo ya exista.");
      else toast.error("El correo o la contraseña no coinciden.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-background p-4 text-foreground lg:grid-cols-2">
      <div className="surface-ink hidden flex-col justify-between p-12 lg:flex">
        <Link to="/" aria-label="Strahan" className="self-start"><Logo onInk /></Link>
        <blockquote className="max-w-lg font-serif text-5xl leading-tight">
          Lámpara es a mis pies tu palabra, y <span className="marker">lumbrera a mi camino.</span>
          <cite className="mt-6 block font-sans text-base not-italic text-paper/75">Salmo 119:105</cite>
        </blockquote>
      </div>

      <main className="flex items-center justify-center px-2 py-10">
        <div className="w-full max-w-sm">
          <Link to="/" aria-label="Strahan" className="mb-10 inline-block lg:hidden"><Logo /></Link>
          <h1 className="text-4xl font-medium tracking-tight">{isSignup ? "Crea tu cuenta" : "Hola de nuevo"}</h1>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            {isSignup && (
              <div className="space-y-2">
                <Label htmlFor="username">Nombre de usuario</Label>
                <Input id="username" value={username} onChange={event => setUsername(event.target.value)} autoComplete="username" className="h-12 bg-card" required />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">Correo</Label>
              <Input id="email" type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" className="h-12 bg-card" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Contraseña</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={event => setPassword(event.target.value)}
                autoComplete={isSignup ? "new-password" : "current-password"}
                className="h-12 bg-card"
                required
              />
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={isLoading}>
              {isLoading ? "Un momento…" : isSignup ? "Crear cuenta" : "Entrar"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            {isSignup ? "¿Ya tienes cuenta?" : "¿Es tu primera vez?"}{" "}
            <button
              type="button"
              onClick={() => setIsSignup(current => !current)}
              className="rounded font-medium text-foreground underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {isSignup ? "Inicia sesión" : "Crea una cuenta"}
            </button>
          </p>
        </div>
      </main>
    </div>
  );
};

export default Auth;
