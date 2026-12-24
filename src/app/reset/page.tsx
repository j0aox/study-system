"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { Button, Card, Input } from "@/components/ui";

export default function Reset() {
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <main className="min-h-dvh grid place-items-center p-4 bg-subtle">
      <Card className="w-full max-w-sm">
        <form className="space-y-3" onSubmit={async (e) => {
          e.preventDefault();
          const { error } = await supabase().auth.updateUser({ password });
          if (error) setMsg(error.message); else location.assign("/");
        }}>
          <h1 className="text-xl font-semibold">Nova senha</h1>
          <p className="text-sm text-muted">Escolha uma senha para voltar aos estudos.</p>
          <Input label="Senha (mínimo 10 caracteres)" type="password" minLength={10} required value={password} onChange={(e) => setPassword(e.target.value)} />
          <Button className="w-full">Salvar</Button>
          {msg && <p role="alert" className="text-sm">{msg}</p>}
        </form>
      </Card>
    </main>
  );
}
