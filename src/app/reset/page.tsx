"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { Button, Card, Input } from "@/components/ui";

export default function Reset() {
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <main className="min-h-dvh bg-subtle p-4 grid place-items-center">
      <section className="w-full max-w-xl overflow-hidden rounded-[2rem] border border-line bg-card">
        <div className="bg-fg text-bg p-7 md:p-9"><p className="text-xs uppercase tracking-[.2em] opacity-60">SEGURANÇA DA CONTA</p><h1 className="mt-3 text-3xl font-semibold tracking-tight">Defina uma nova senha.</h1><p className="mt-2 text-sm opacity-65">Uma última etapa para voltar ao seu ambiente de estudos.</p></div>
        <form className="p-7 md:p-9 space-y-4" onSubmit={async (e) => {
          e.preventDefault();
          const { error } = await supabase().auth.updateUser({ password });
          if (error) setMsg(error.message); else location.assign("/");
        }}>
          <Input label="Nova senha (mínimo 10 caracteres)" type="password" minLength={10} required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="text-xs text-muted">Use uma senha longa e exclusiva para proteger seus dados de estudo.</p>
          <Button className="w-full !rounded-xl !min-h-12">Salvar nova senha</Button>
          {msg && <p role="alert" className="rounded-xl bg-danger/10 text-danger p-3 text-sm">{msg}</p>}
        </form>
      </section>
    </main>
  );
}
