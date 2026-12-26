"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/client";
import { mergePrefs, type Prefs } from "@/lib/prefs";
import type { Subject, Topic } from "@/lib/types";
import { Button, Loading, Modal, Input } from "./ui";

type Ask = { text: string; word?: string; resolve: (ok: boolean) => void };
type Ctx = {
  user: User; prefs: Prefs; savePrefs: (p: Partial<Prefs>) => Promise<void>;
  subjects: Subject[]; topics: Topic[]; reload: () => Promise<void>;
  toast: (msg: string) => void; fail: (e: unknown) => void;
  confirm: (text: string, word?: string) => Promise<boolean>;
};
const AppContext = createContext<Ctx | null>(null);
export const useApp = () => useContext(AppContext)!;

/** Lança o erro do Supabase em vez de ignorá-lo. */
export function must<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}
/** Busca todas as linhas em páginas (o PostgREST limita cada resposta). */
export async function fetchAll<T>(make: () => { range: (a: number, b: number) => PromiseLike<{ data: unknown; error: { message: string } | null }> }): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; ; i += 1000) {
    const page = must(await make().range(i, i + 999)) as T[];
    out.push(...page);
    if (page.length < 1000) return out;
  }
}

/** Carregamento assíncrono com erro visível e recarga manual. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setError("");
    fn().then((d) => live && setData(d)).catch((e) => live && setError(e.message));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { data, error, reload: () => setTick((t) => t + 1) };
}
export const LoadState = ({ error, retry }: { error: string; retry: () => void }) =>
  error ? <div role="alert" className="p-6 space-y-2"><p>Não foi possível carregar: {error}</p><Button variant="outline" onClick={retry}>Tentar novamente</Button></div> : <Loading />;

export function applyLook(p: Prefs) {
  const el = document.documentElement;
  const ocean = p.theme === "ocean";
  const dark = ocean || p.theme === "dark" || (p.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  el.classList.toggle("dark", dark);
  el.classList.toggle("theme-sepia", p.theme === "sepia");
  el.classList.toggle("theme-ocean", ocean);
  el.classList.toggle("no-anim", !p.animations);
  // A cor escolhida personaliza ações e destaques sem alterar as cores semânticas.
  const accent = /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : "#3b5bfd";
  const channels = accent.slice(1).match(/.{2}/g)!.map((v) => parseInt(v, 16) / 255);
  const luminance = channels.map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    .reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
  el.style.setProperty("--primary", accent);
  el.style.setProperty("--primary-text", accent);
  el.style.setProperty("--on-primary", luminance > 0.45 ? "#171717" : "#ffffff");
  try { localStorage.setItem("look", JSON.stringify({ theme: p.theme })); } catch { /* opcional */ }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{ user: User; prefs: Prefs; subjects: Subject[]; topics: Topic[] }>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [ask, setAsk] = useState<Ask>();
  const [typed, setTyped] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const prefsRef = useRef<Prefs>(undefined);

  const toast = useCallback((m: string) => {
    setMessage(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(""), 5000);
  }, []);
  const fail = useCallback((e: unknown) => toast(e instanceof Error ? e.message : "Algo deu errado. Tente novamente."), [toast]);

  const reload = useCallback(async () => {
    try {
      const db = supabase();
      const { data: { user } } = await db.auth.getUser();
      if (!user) return location.assign("/login");
      const [p, s, t] = await Promise.all([
        db.from("preferences").select("data").maybeSingle(),
        fetchAll<Subject>(() => db.from("subjects").select("*").order("position").order("name")),
        fetchAll<Topic>(() => db.from("topics").select("*").order("position").order("name")),
      ]);
      const saved = (must(p) as { data: unknown } | null)?.data;
      const prefs = mergePrefs(saved);
      if (!saved) {
        prefs.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || prefs.timezone;
        must(await db.from("preferences").upsert({ user_id: user.id, data: prefs }));
        must(await db.from("profiles").upsert({ user_id: user.id, display_name: user.user_metadata?.full_name ?? "" }, { ignoreDuplicates: true }));
      }
      prefsRef.current = prefs;
      applyLook(prefs);
      setState({ user, prefs, subjects: s, topics: t });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha de conexão");
    }
  }, []);
  useEffect(() => { reload(); }, [reload]);

  const savePrefs = useCallback(async (patch: Partial<Prefs>) => {
    const prefs = { ...prefsRef.current!, ...patch };
    prefsRef.current = prefs;
    applyLook(prefs);
    setState((s) => s && { ...s, prefs });
    const { error } = await supabase().from("preferences").update({ data: prefs, updated_at: new Date().toISOString() }).not("user_id", "is", null);
    if (error) toast("Preferência não salva: " + error.message);
  }, [toast]);

  const confirm = useCallback((text: string, word?: string) => new Promise<boolean>((resolve) => { setTyped(""); setAsk({ text, word, resolve }); }), []);
  const answer = (ok: boolean) => { ask?.resolve(ok); setAsk(undefined); };

  if (!state) return error ? <LoadState error={error} retry={() => location.reload()} /> : <Loading />;
  return (
    <AppContext.Provider value={{ ...state, savePrefs, reload, toast, fail, confirm }}>
      {children}
      <div aria-live="polite" className="fixed bottom-20 md:bottom-4 inset-x-4 flex justify-center pointer-events-none z-50">
        {message && <p className="pointer-events-auto rounded-xl bg-fg text-bg px-4 py-2 text-sm shadow-lg">{message}</p>}
      </div>
      {ask && (
        <Modal title="Confirmar" onClose={() => answer(false)}>
          <p className="text-sm mb-3">{ask.text}</p>
          {ask.word && <Input label={`Digite "${ask.word}" para confirmar`} value={typed} onChange={(e) => setTyped(e.target.value)} />}
          <div className="flex justify-end gap-2 mt-4">
            <Button variant="outline" onClick={() => answer(false)}>Cancelar</Button>
            <Button variant="danger" disabled={!!ask.word && typed !== ask.word} onClick={() => answer(true)}>Confirmar</Button>
          </div>
        </Modal>
      )}
    </AppContext.Provider>
  );
}
