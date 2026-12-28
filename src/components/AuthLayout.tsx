import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Logo } from "@/components/Logo";

/** The frame of the pages to sign in, sign up and recover the password */
export const AuthLayout = ({ children }: { children: ReactNode }) => (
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
        {children}
      </div>
    </main>
  </div>
);
