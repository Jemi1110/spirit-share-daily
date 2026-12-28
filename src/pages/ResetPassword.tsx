import { type FormEvent, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { AuthLayout } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, authAPI } from "@/services/api";

/** Opened from the email: /reset-password#uid/token */
const ResetPassword = () => {
  const [uid, token] = useLocation().hash.slice(1).split("/");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [password, setPassword] = useState("");
  const reset = useMutation({
    mutationFn: () => authAPI.resetPassword({ uid, token, password }),
    onSuccess: () => {
      queryClient.clear(); // What the previous session had loaded
      toast.success("Contraseña cambiada. Ya puedes entrar con ella.");
      navigate("/auth", { replace: true });
    },
  });
  const errorStatus = reset.error instanceof ApiError ? reset.error.status : 0;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    reset.mutate();
  };

  if (!uid || !token || errorStatus === 410) {
    return (
      <AuthLayout>
        <h1 className="text-4xl font-medium tracking-tight">Este enlace ya no sirve</h1>
        <p className="mt-4 text-muted-foreground">Cada enlace funciona una sola vez, durante una hora.</p>
        <Button asChild size="lg" className="mt-8 w-full"><Link to="/forgot-password">Pedir otro enlace</Link></Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <h1 className="text-4xl font-medium tracking-tight">Elige una contraseña nueva</h1>
      <form onSubmit={handleSubmit} className="mt-8 space-y-5">
        <div className="space-y-2">
          <Label htmlFor="password">Contraseña nueva</Label>
          <Input
            id="password"
            type="password"
            value={password}
            onChange={event => setPassword(event.target.value)}
            autoComplete="new-password"
            minLength={8}
            aria-describedby="password-help"
            className="h-12 bg-card"
            required
          />
          <p id="password-help" className="text-sm text-muted-foreground">Al menos 8 caracteres. Que no sea solo números, muy común ni parecida a tu nombre o correo.</p>
        </div>
        {reset.isError && (
          <p role="alert" className="text-sm text-destructive">
            {errorStatus === 400 ? "Esa contraseña es fácil de adivinar. Prueba con otra." : "No hay conexión con Strahan. Inténtalo otra vez en un momento."}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full" disabled={reset.isPending}>{reset.isPending ? "Un momento…" : "Guardar contraseña"}</Button>
      </form>
    </AuthLayout>
  );
};

export default ResetPassword;
