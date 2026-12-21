import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

const NotFound = () => (
  <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center text-foreground">
    <p aria-hidden className="font-dots text-9xl leading-none">404</p>
    <h1 className="mt-6 text-2xl font-medium tracking-tight">Esta página no existe</h1>
    <p className="mt-2 text-muted-foreground">Puede que el enlace esté mal escrito o que la hayan quitado.</p>
    <Button className="mt-8" asChild><Link to="/">Ir al inicio</Link></Button>
  </main>
);

export default NotFound;
