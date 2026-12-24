"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { APP_NAME } from "@/lib/config";
import { Button, Card, Input } from "@/components/ui";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const e = new URLSearchParams(location.search).get("error");
    if (e) setMsg(e === "unauthorized" ? "Esta conta não está autorizada." : "Não foi possível concluir o acesso.");
  }, []);

  async function run(fn: () => Promise<{ error: { message: string } | null }>, ok?: () => void) {
    setBusy(true); setMsg("");
    const { error } = await fn();
    setBusy(false);
    if (error) setMsg(error.message === "Invalid login credentials" ? "E-mail ou senha incorretos." : error.message);
    else ok?.();
  }

  return (
    <main className="min-h-dvh grid lg:grid-cols-2">
      <section className="hidden lg:flex flex-col justify-end p-12 bg-[#0a0a0b] text-white"><h2 className="text-4xl font-semibold tracking-tight max-w-md">Revise na hora certa e acompanhe seu progresso.</h2></section>
      <div className="grid place-items-center p-4">
      <Card className="w-full max-w-sm space-y-4 p-8">
        <span aria-hidden className="mx-auto grid place-items-center size-11 rounded-xl bg-primary text-white text-lg font-bold">{APP_NAME[0]}</span>
        <h1 className="text-2xl font-semibold text-center">{APP_NAME}</h1>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault();
          run(() => supabase().auth.signInWithPassword({ email, password }), () => location.assign("/")); }}>
          <Input label="E-mail" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Input label="Senha" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <Button className="w-full" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</Button>
        </form>
        <Button variant="outline" className="w-full" disabled={busy} onClick={() => run(() =>
          supabase().auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${location.origin}/auth/callback` } }))}>
          Entrar com Google
        </Button>
        <button className="text-sm text-muted underline w-full" onClick={() => {
          if (!email) return setMsg("Digite seu e-mail acima.");
          run(() => supabase().auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback?next=/reset` }),
            () => setMsg("Se o e-mail estiver autorizado, você receberá um link de recuperação."));
        }}>Esqueci minha senha</button>
        {msg && <p role="alert" className="text-sm text-center">{msg}</p>}
      </Card></div>
    </main>
  );
}
