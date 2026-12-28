import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import { toast } from "sonner";
import { AuthLayout } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, authAPI } from "@/services/api";

const ERRORS: Record<number, string> = {
  400: "Revisa el correo: no parece una dirección válida.",
  429: "Ya pediste varios enlaces. Revisa tu correo o espera una hora.",
  503: "Strahan todavía no puede enviar correos. Escribe a quien lo administra.",
};

const ForgotPassword = () => {
  // What was already typed to sign in
  const [email, setEmail] = useState<string>(useLocation().state?.email ?? "");
  const request = useMutation({
    mutationFn: () => authAPI.requestPasswordReset(email),
    onError: error => toast.error(
      (error instanceof ApiError && ERRORS[error.status]) || "No hay conexión con Strahan. Inténtalo otra vez en un momento.",
    ),
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    request.mutate();
  };

  return (
    <AuthLayout>
      {request.isSuccess ? (
        <div role="status">
          <h1 className="text-4xl font-medium tracking-tight">Revisa tu correo</h1>
          <p className="mt-4 text-muted-foreground">
            Si hay una cuenta con <strong className="break-words font-medium text-foreground">{email}</strong>, te llegará un enlace para elegir una contraseña nueva. Funciona durante una hora.
          </p>
          <p className="mt-4 text-muted-foreground">¿No aparece? Mira en la carpeta de spam.</p>
        </div>
      ) : (
        <>
          <h1 className="text-4xl font-medium tracking-tight">Recupera tu cuenta</h1>
          <p className="mt-4 text-muted-foreground">Te enviaremos un enlace para elegir una contraseña nueva.</p>
          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email">Correo</Label>
              <Input id="email" type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" className="h-12 bg-card" required />
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={request.isPending}>{request.isPending ? "Un momento…" : "Enviar enlace"}</Button>
          </form>
        </>
      )}
      <p className="mt-6 text-center text-sm"><Link to="/auth" className="rounded font-medium underline underline-offset-4">Volver a iniciar sesión</Link></p>
    </AuthLayout>
  );
};

export default ForgotPassword;
