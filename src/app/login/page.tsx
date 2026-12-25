"use client";
import { useEffect, useState } from "react";
import { ArrowRight, Layers } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { APP_NAME } from "@/lib/config";
import { Button, Card, Input } from "@/components/ui";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [signup, setSignup] = useState(false);

  useEffect(() => {
    const e = new URLSearchParams(location.search).get("error");
    if (e) setMsg(e === "unauthorized" ? "Esta conta não está autorizada." : "Não foi possível concluir o acesso.");
  }, []);

  async function run(fn: () => Promise<{ error: { message: string } | null }>, ok?: () => void) {
    setBusy(true); setMsg("");
    const { error } = await fn();
    setBusy(false);
    if (error) setMsg(error.message === "Invalid login credentials" ? "E-mail ou senha incorretos." : error.message === "Database error saving new user" ? "Este e-mail não está autorizado." : error.message);
    else ok?.();
  }

  const submit = () => signup
    ? run(async () => {
        const r = await supabase().auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/auth/callback` } });
        if (r.data.session) location.assign("/");
        return r;
      }, () => setMsg("Confira seu e-mail para confirmar o cadastro."))
    : run(() => supabase().auth.signInWithPassword({ email, password }), () => location.assign("/"));

  return (
    <main className="min-h-dvh grid place-items-center p-4">
      <Card className="w-full max-w-md !p-8">
        <div className="flex items-center gap-3 mb-6">
          <span aria-hidden className="grid place-items-center size-10 rounded-xl bg-primary text-on-primary"><Layers size={20} /></span>
          <div><p className="text-lg font-bold leading-tight">{APP_NAME}</p><p className="text-xs text-muted">Aprendizagem espaçada com FSRS</p></div>
        </div>
        <h1 className="text-xl font-semibold">{signup ? "Criar sua conta" : "Bem-vindo de volta"}</h1>
        <p className="text-sm text-muted mt-1 mb-6">{signup ? "Use um e-mail autorizado para se cadastrar." : "Entre para continuar suas revisões e metas de hoje."}</p>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <Input label="E-mail" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Input label={signup ? "Senha (mínimo 10 caracteres)" : "Senha"} type="password" required minLength={signup ? 10 : undefined} autoComplete={signup ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
          <Button className="w-full" disabled={busy}>{busy ? "Aguarde…" : signup ? "Criar conta" : "Entrar no sistema"}<ArrowRight size={16} aria-hidden /></Button>
        </form>
        <Button variant="outline" className="w-full mt-3" disabled={busy} onClick={() => run(() =>
          supabase().auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${location.origin}/auth/callback` } }))}>Continuar com Google</Button>
        {msg && <p role="alert" className="text-sm text-center mt-3">{msg}</p>}
        <div className="mt-6 pt-4 border-t border-line flex flex-wrap justify-between gap-2 text-sm">
          <button className="text-primary font-medium hover:underline" onClick={() => { setSignup(!signup); setMsg(""); }}>{signup ? "Já tenho conta" : "Criar conta"}</button>
          {!signup && <button className="text-muted hover:underline" onClick={() => {
            if (!email) return setMsg("Digite seu e-mail acima.");
            run(() => supabase().auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback?next=/reset` }),
              () => setMsg("Se o e-mail estiver autorizado, você receberá um link de recuperação."));
          }}>Esqueci minha senha</button>}
        </div>
      </Card>
    </main>
  );
}
