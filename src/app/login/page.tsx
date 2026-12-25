"use client";
import { useEffect, useState } from "react";
import { ArrowRight, Layers } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { APP_NAME } from "@/lib/config";
import { Button, Input } from "@/components/ui";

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
    <main className="min-h-dvh bg-subtle p-3 md:p-5 lg:p-7 grid lg:grid-cols-[minmax(0,1.1fr)_minmax(25rem,.9fr)] gap-3 md:gap-5">
      <section className="relative overflow-hidden rounded-[2rem] bg-fg text-bg p-7 md:p-10 xl:p-14 flex flex-col justify-between min-h-[22rem] lg:min-h-[calc(100dvh-3.5rem)]">
        <div className="absolute -right-32 -top-24 size-[28rem] rounded-full border border-bg/10" /><div className="absolute right-12 -bottom-56 size-[30rem] rounded-full border border-bg/10" />
        <div className="relative flex items-center gap-3"><span className="grid size-11 place-items-center rounded-2xl bg-bg text-fg"><Layers size={21} /></span><div><p className="font-semibold">{APP_NAME}</p><p className="text-xs opacity-60">Seu ambiente de aprendizagem</p></div></div>
        <div className="relative max-w-2xl py-12 lg:py-0"><p className="text-xs uppercase tracking-[.22em] opacity-60">ESTUDE COM INTENÇÃO</p><h1 className="mt-5 text-4xl md:text-6xl xl:text-7xl font-semibold tracking-[-.06em] leading-[.98]">Aprender é<br/>construir memória.</h1><p className="mt-6 max-w-lg text-sm md:text-base leading-relaxed opacity-70">Um espaço pessoal para organizar conhecimento, praticar com propósito e acompanhar sua evolução ao longo do tempo.</p>
          <div className="mt-9 grid sm:grid-cols-3 gap-4 border-t border-bg/15 pt-5 text-xs opacity-70"><div><b className="block text-bg text-sm mb-1">01</b>Revisão inteligente</div><div><b className="block text-bg text-sm mb-1">02</b>Aprendizagem ativa</div><div><b className="block text-bg text-sm mb-1">03</b>Progresso visível</div></div></div>
        <p className="relative text-[11px] opacity-45">Um ambiente privado. Um passo de cada vez.</p>
      </section>
      <section className="rounded-[2rem] bg-card border border-line flex items-center justify-center p-6 md:p-10">
        <div className="w-full max-w-md">
          <div className="mb-9"><p className="eyebrow uppercase tracking-[.2em]">ACESSO AO SISTEMA</p><h2 className="mt-3 text-3xl font-semibold tracking-tight">{signup ? "Criar sua conta" : "Bem-vindo de volta."}</h2><p className="mt-2 text-sm text-muted">{signup ? "Use um e-mail autorizado para se cadastrar." : "Entre para continuar de onde seus estudos pararam."}</p></div>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <Input label="E-mail" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input label={signup ? "Senha (mínimo 10 caracteres)" : "Senha"} type="password" required minLength={signup ? 10 : undefined} autoComplete={signup ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
            <Button className="w-full !rounded-xl !min-h-12" disabled={busy}>{busy ? "Aguarde…" : signup ? "Criar conta" : "Entrar no sistema"}<ArrowRight size={16} aria-hidden /></Button>
          </form>
          <Button variant="outline" className="w-full mt-3 !rounded-xl !min-h-12" disabled={busy} onClick={() => run(() => supabase().auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${location.origin}/auth/callback` } }))}>Continuar com Google</Button>
          {msg && <p role="alert" className="text-sm mt-4 rounded-xl bg-danger/10 text-danger p-3">{msg}</p>}
          <div className="mt-7 pt-5 border-t border-line flex flex-wrap justify-between gap-3 text-sm">
            <button className="text-primary font-medium hover:underline" onClick={() => { setSignup(!signup); setMsg(""); }}>{signup ? "Já tenho conta" : "Criar conta"}</button>
            {!signup && <button className="text-muted hover:underline" onClick={() => { if (!email) return setMsg("Digite seu e-mail acima."); run(() => supabase().auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback?next=/reset` }), () => setMsg("Se o e-mail estiver autorizado, você receberá um link de recuperação.")); }}>Esqueci minha senha</button>}
          </div>
        </div>
      </section>
    </main>
  );
}
