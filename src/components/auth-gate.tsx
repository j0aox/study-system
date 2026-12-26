import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { ArrowRight, BookOpen, ChartNoAxesColumnIncreasing, Eye, EyeOff, LockKeyhole, Mail, Moon, RotateCcw, Sun } from "lucide-react";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import "../styles/auth.css";

type AuthGateProps = {
  children: (signOut: () => Promise<void>, displayName: string) => ReactNode;
};

type AuthStatus = "loading" | "signed-out" | "checking" | "authorized" | "denied";

function readableError(message: string) {
  const value = message.toLowerCase();
  if (value.includes("invalid login credentials")) return "E-mail ou senha incorretos.";
  if (value.includes("email not confirmed")) return "Confirme o e-mail da conta antes de entrar.";
  if (value.includes("too many requests")) return "Muitas tentativas. Aguarde alguns minutos e tente novamente.";
  if (value.includes("failed to fetch") || value.includes("network")) return "Não foi possível conectar ao Supabase. Verifique a URL e sua conexão.";
  return message || "Não foi possível entrar. Tente novamente.";
}

export default function AuthGate({ children }: AuthGateProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [hasAuthorizedSession, setHasAuthorizedSession] = useState(false);
  const hasAuthorizedSessionRef = useRef(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const displayName = (() => {
    const metadata = session?.user.user_metadata ?? {};
    const candidate = metadata.full_name ?? metadata.name ?? metadata.display_name;
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
    const emailName = session?.user.email?.split("@")[0]?.replace(/[._-]+/g, " ").trim();
    return emailName ? emailName.replace(/\b\p{L}/gu, letter => letter.toLocaleUpperCase("pt-BR")) : "Estudante";
  })();

  useEffect(() => {
    const client = supabase;
    if (!client) {
      setStatus("signed-out");
      return;
    }

    let alive = true;
    client.auth.getSession().then(({ data, error: sessionError }) => {
      if (!alive) return;
      if (sessionError) {
        setError(readableError(sessionError.message));
        setStatus("signed-out");
        return;
      }
      setSession(data.session);
      setStatus(data.session ? "checking" : "signed-out");
    });

    const { data: listener } = client.auth.onAuthStateChange((event, nextSession) => {
      if (!alive) return;
      setSession(nextSession);
      // Token refreshes happen when a tab regains focus. Keep the authorized
      // app mounted so its current page, theme and in-progress UI are preserved.
      if (event === "SIGNED_OUT") {
        hasAuthorizedSessionRef.current = false;
        setHasAuthorizedSession(false);
        setStatus("signed-out");
      } else if (event === "SIGNED_IN" || event === "INITIAL_SESSION") {
        // Do not unmount an already authorized app while Supabase refreshes
        // or revalidates the current session after tab focus.
        if (!hasAuthorizedSessionRef.current) setStatus(nextSession ? "checking" : "signed-out");
      }
      setError("");
    });

    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client || !session) return;
    let alive = true;

    client.rpc("is_authorized").then(async ({ data, error: permissionError }) => {
      if (!alive) return;
      if (permissionError || data !== true) {
        await client.auth.signOut();
        if (!alive) return;
        setSession(null);
        setHasAuthorizedSession(false);
        setStatus("denied");
        setError(permissionError
          ? "Não foi possível validar a autorização no banco. Confirme se as migrações 0001 e 0002 do Supabase foram aplicadas."
          : "Esta conta não está autorizada a acessar o Study System. Solicite a liberação do e-mail no Supabase.");
        return;
      }
      hasAuthorizedSessionRef.current = true;
      setHasAuthorizedSession(true);
      setStatus("authorized");
      setError("");
    });

    return () => {
      alive = false;
    };
  }, [session]);

  const handleSignIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError("");
    setNotice("");
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (signInError) {
      setError(readableError(signInError.message));
      setBusy(false);
      return;
    }
    setPassword("");
    setBusy(false);
  };

  const handlePasswordReset = async () => {
    if (!supabase || !email.trim()) {
      setError("Informe seu e-mail para receber o link de recuperação.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: window.location.origin,
    });
    if (resetError) setError(readableError(resetError.message));
    else setNotice("Se o e-mail estiver cadastrado, você receberá as instruções de recuperação.");
    setBusy(false);
  };

  const signOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setHasAuthorizedSession(false);
    setStatus("signed-out");
  };

  if ((status === "loading" || status === "checking") && !hasAuthorizedSession) {
    return <div className="ss-auth-loading"><span className="ss-auth-spinner" /><p>{status === "checking" ? "Validando acesso..." : "Carregando Study System..."}</p></div>;
  }

  if (hasAuthorizedSession && session) return <>{children(signOut, displayName)}</>;
  if (status === "authorized") return <>{children(signOut, displayName)}</>;

  return (
    <main className={"ss-auth-screen ss-auth-reference " + (theme === "dark" ? "is-dark" : "is-light")}>
      <aside className="ss-auth-story">
        <div className="ss-auth-story-brand"><span><BookOpen size={22}/></span><b>Study System</b></div>
        <h1>Um passo de cada vez, todos os dias.</h1>
        <div className="ss-auth-story-features">
          <div><span><RotateCcw size={20}/></span><p><b>Revisão espaçada</b><small>Os cartões voltam na hora certa.</small></p></div>
          <div><span><BookOpen size={20}/></span><p><b>Simulados e questões</b><small>Pratique e veja onde errar menos.</small></p></div>
          <div><span><ChartNoAxesColumnIncreasing size={20}/></span><p><b>Seu progresso</b><small>Constância, horas e acerto por matéria.</small></p></div>
        </div>
      </aside>
      <section className="ss-auth-panel">
        <button type="button" className="ss-auth-theme-toggle" onClick={() => setTheme(value => value === "light" ? "dark" : "light")} aria-label={theme === "light" ? "Ativar tema escuro" : "Ativar tema claro"} title={theme === "light" ? "Tema escuro" : "Tema claro"}>
          {theme === "light" ? <Moon size={18}/> : <Sun size={18}/>}
        </button>
        <div className="ss-auth-card">
          <div className="ss-auth-intro">
            <span className="ss-auth-eyebrow">ACESSO PRIVADO</span>
            <h2>Bem-vindo de volta</h2>
            <p>Entre para continuar de onde parou.</p>
          </div>
          {!isSupabaseConfigured ? (
            <div className="ss-auth-config" role="alert">
              <b>Conexão com o Supabase não configurada.</b>
              <p>Crie o arquivo <code>.env.local</code> na raiz do projeto e informe:</p>
              <pre>VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co{"\n"}VITE_SUPABASE_ANON_KEY=SUA_CHAVE_PUBLICA</pre>
              <small>Depois, reinicie o servidor com <code>npm run dev</code>.</small>
            </div>
          ) : (
            <form className="ss-auth-form" onSubmit={handleSignIn}>
              <label htmlFor="ss-auth-email">E-mail</label>
              <div className="ss-auth-input-wrap"><Mail size={18}/><input id="ss-auth-email" type="email" autoComplete="username" placeholder="voce@exemplo.com" value={email} onChange={event => setEmail(event.target.value)} required /></div>
              <label htmlFor="ss-auth-password">Senha</label>
              <div className="ss-auth-input-wrap"><LockKeyhole size={18}/><input id="ss-auth-password" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="Sua senha" value={password} onChange={event => setPassword(event.target.value)} required /><button type="button" className="ss-auth-eye" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}>{showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div>
              <div className="ss-auth-form-options"><span>Conta pessoal</span><button className="ss-auth-reset" type="button" onClick={handlePasswordReset} disabled={busy}>Esqueci a senha</button></div>
              <button className="ss-auth-submit" type="submit" disabled={busy}>{busy ? "Aguarde..." : <>Entrar <ArrowRight size={17}/></>}</button>
            </form>
          )}
          {error && <p className="ss-auth-error" role="alert">{error}</p>}
          {notice && <p className="ss-auth-notice" role="status">{notice}</p>}
          <div className="ss-auth-footnote"><LockKeyhole size={14}/> Acesso privado. Não há criação pública de contas.</div>
        </div>
      </section>
    </main>
  );
}
