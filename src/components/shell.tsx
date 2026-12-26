"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BarChart3, Bell, BookOpen, CalendarDays, FileUp, Home, Library, ListChecks, LogOut, Menu, Moon, NotebookPen, PanelLeft, Search, Settings, Sun, Sunrise, Target, Timer } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { APP_NAME } from "@/lib/config";
import { dayKey, goalProgress, type AnswerDay } from "@/lib/stats";
import type { Goal } from "@/lib/types";
import { useApp } from "./app";
import { Palette } from "./palette";
import { Button, cx, Modal } from "./ui";

const GROUPS = [
  ["Estudar", [["/", "Painel", Home], ["/today", "Meu dia", Sunrise], ["/exams", "Simulados", Timer], ["/calendar", "Calendário", CalendarDays]]],
  ["Conteúdo", [["/subjects", "Matérias", BookOpen], ["/editor/new", "Perguntas e Respostas", ListChecks], ["/library", "Biblioteca", Library], ["/import", "Importar", FileUp]]],
  ["Desempenho", [["/stats", "Estatísticas", BarChart3], ["/errors", "Caderno de erros", NotebookPen], ["/goals", "Metas", Target]]],
] as const;
const SETTINGS = ["/settings", "Configurações", Settings] as const;
const SUB: Record<string, string> = {
  "/": "Visão geral do seu desempenho e agenda", "/today": "O que revisar hoje e como montar sua sessão", "/exams": "Monte uma prova e compare seus resultados",
  "/calendar": "Revisões previstas e concluídas", "/subjects": "Organize matérias e assuntos", "/library": "Todas as suas questões em um só lugar",
  "/import": "Traga questões em JSON ou CSV", "/stats": "Como seu desempenho evolui", "/errors": "Volte ao que ainda não firmou", "/goals": "Ritmo, sequência e conquistas", "/settings": "Conta, aparência e estudo",
};
type Item = readonly [string, string, typeof Home];
const NAV: Item[] = [...GROUPS.flatMap((g): readonly Item[] => g[1]), SETTINGS];
const MOBILE = ["/", "/today", "/library", "/exams"];
const SHORT: Record<string, string> = { "/": "Painel" };
const tab = "flex flex-col items-center justify-center gap-0.5 min-h-12 rounded-xl text-[.6875rem]";

type Note = { id: string; title: string; body: string; read_at: string | null; created_at: string };
const ACCENT_COLORS = [
  { name: "Azul", value: "#3b5bfd" },
  { name: "Laranja", value: "#e2591c" },
  { name: "Lavanda", value: "#8561ee" },
  { name: "Petróleo", value: "#14858f" },
  { name: "Orquídea", value: "#c13aab" },
] as const;

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { user, fail, prefs, savePrefs, subjects } = useApp();
  const router = useRouter();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [goal, setGoal] = useState<{ value: number; target: number; title: string; detail: string }>();
  const [version, setVersion] = useState(0);
  // a página de Metas avisa quando algo muda, para o card atualizar na hora
  useEffect(() => {
    const refresh = () => setVersion((v) => v + 1);
    window.addEventListener("goals-changed", refresh);
    return () => window.removeEventListener("goals-changed", refresh);
  }, []);
  const [collapsed, setCollapsed] = useState(false);
  const [menu, setMenu] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const [open, setOpen] = useState(false);
  const [colorOpen, setColorOpen] = useState(false);
  const colorPickerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!colorOpen) return;
    const dismissOutside = (event: PointerEvent) => {
      if (!colorPickerRef.current?.contains(event.target as Node)) setColorOpen(false);
    };
    const dismissEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setColorOpen(false);
    };
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissEscape);
    };
  }, [colorOpen]);
  const active = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));

  useEffect(() => {
    supabase().from("notifications").select("*").order("created_at", { ascending: false }).limit(30)
      .then(({ data }: { data: unknown }) => setNotes((data as Note[]) ?? []));
  }, [path]);
  // contadores do menu e meta de hoje; se falhar, o menu só não mostra os números
  useEffect(() => {
    const db = supabase();
    let live = true;
    Promise.all([
      db.from("question_overview").select("id", { count: "exact", head: true }),
      db.from("question_overview").select("id", { count: "exact", head: true }).gt("misses", 0),
      db.from("goals").select("*"),
      db.rpc("stats_daily", { p_tz: prefs.timezone }),
    ]).then(([all, errors, goals, stats]) => {
      if (!live) return;
      setCounts({ "/library": all.count ?? 0, "/errors": errors.count ?? 0 });
      // mostra a meta mais próxima: diária antes de semanal, geral antes de por matéria, questões antes de minutos
      const rank = (g: Goal) => (g.kind.startsWith("daily") ? 0 : 4) + (g.subject_id ? 2 : 0) + (g.kind.endsWith("minutes") ? 1 : 0);
      const g = [...((goals.data as Goal[] | null) ?? [])].sort((a, b) => rank(a) - rank(b))[0];
      const answers = (stats.data as { answers: AnswerDay[] } | null)?.answers ?? [];
      setGoal(g && {
        target: g.target, value: goalProgress(g, answers, dayKey(new Date(), prefs.timezone)),
        title: g.kind.startsWith("daily") ? "Meta de hoje" : "Meta da semana",
        detail: [g.kind.endsWith("minutes") ? "minutos" : "questões", subjects.find((x) => x.id === g.subject_id)?.name].filter(Boolean).join(" · "),
      });
    });
    return () => { live = false; };
  }, [path, prefs.timezone, subjects, version]);
  const unread = notes.filter((n) => !n.read_at).length;

  async function openNotes() {
    setOpen(true);
    const { error } = await supabase().from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
    if (error) fail(new Error(error.message));
  }
  async function logout() {
    await supabase().auth.signOut();
    location.assign("/login");
  }

  const name: string = user.user_metadata?.full_name || user.email?.split("@")[0] || "";
  const current = NAV.find((n) => active(n[0]));
  const group = GROUPS.find((g) => g[1].some((n) => n === current))?.[0];
  const dark = () => document.documentElement.classList.contains("dark");
  const selectedAccent = ACCENT_COLORS.find((color) => color.value === prefs.color) ?? ACCENT_COLORS[0];
  const accentOptions = [...ACCENT_COLORS.filter((color) => color.value !== selectedAccent.value)];
  accentOptions.splice(2, 0, selectedAccent);

  const link = ([href, label, Icon]: Item, compact: boolean) => (
    <Link key={href} href={href} title={label} aria-label={compact ? label : undefined} aria-current={active(href) ? "page" : undefined} onClick={() => setMenu(false)}
      className={cx("flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm min-h-9 max-md:min-h-10 transition", compact && "justify-center",
        active(href) ? "bg-(--side-active) text-(--side-active-fg) font-semibold" : "text-(--side-muted) hover:bg-(--side-hover) hover:text-(--side-fg)")}>
      <Icon size={18} aria-hidden />
      {!compact && <><span className="flex-1 truncate">{label}</span>{!!counts[href] && <span className="text-xs tabular-nums opacity-70">{counts[href]}</span>}</>}
    </Link>
  );
  const heading = "px-3 pt-3 pb-1 text-xs text-(--side-muted)";
  const navigation = (compact: boolean) => (
    <nav aria-label="Principal" className="space-y-0.5">
      {GROUPS.map(([title, items]) => <div key={title} className="space-y-0.5">
        {compact ? <hr className="my-2 border-(--side-line)" /> : <p className={heading}>{title}</p>}
        {items.map((i) => link(i, compact))}
      </div>)}
      {!compact && subjects.length > 0 && <div className="space-y-0.5">
        <p className={heading}>Suas matérias</p>
        {subjects.slice(0, 6).map((s) => <Link key={s.id} href={`/library?subject=${s.id}`} onClick={() => setMenu(false)}
          className="flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm text-(--side-muted) hover:bg-(--side-hover) hover:text-(--side-fg)">
          <span className="size-2 rounded-full shrink-0 bg-neutral-400 dark:bg-neutral-500" /><span className="truncate">{s.name}</span></Link>)}
      </div>}
    </nav>
  );

  return (
    <div className="min-h-dvh md:flex bg-bg">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-card focus:px-4 focus:py-3 focus:font-medium focus:shadow-lg">Pular para o conteúdo</a>
      <aside className={cx("side border-r border-line hidden md:flex flex-col shrink-0 p-3 sticky top-0 h-dvh", collapsed ? "w-18" : "w-64")}>
        <div className={cx("flex items-center gap-2 mb-3", collapsed && "justify-center")}>
          {!collapsed && <><span aria-hidden className="grid place-items-center size-8 rounded-lg bg-primary text-on-primary font-bold">{APP_NAME[0]}</span>
            <span className="flex-1 font-semibold truncate">{APP_NAME}</span></>}
          <button aria-label="Recolher menu" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}
            className="grid place-items-center size-9 rounded-lg text-(--side-muted) hover:bg-(--side-hover)"><PanelLeft size={18} /></button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">{navigation(collapsed)}</div>
        <div className="pt-3 space-y-2">
          {link(SETTINGS, collapsed)}
          <div className={cx("flex items-center border-t border-(--side-line) pt-3", collapsed ? "flex-col gap-1" : "gap-2 px-1")}>
            {!collapsed && <><span aria-hidden className="grid place-items-center size-8 shrink-0 rounded-full bg-primary text-on-primary text-sm font-semibold uppercase ">{name[0]}</span>
              <span className="flex-1 min-w-0 text-sm"><span className="block truncate font-medium">{name}</span><span className="block truncate text-xs text-(--side-muted)">{user.email}</span></span></>}
            <button aria-label="Alternar tema claro e escuro" title="Alternar tema" onClick={() => savePrefs({ theme: dark() ? "light" : "dark" })} className="grid place-items-center size-9 shrink-0 rounded-lg text-(--side-muted) hover:bg-(--side-hover)">
              <Moon size={18} className="dark:hidden" /><Sun size={18} className="hidden dark:block" /></button>
            <div className="relative flex items-center gap-1" ref={colorPickerRef}>
              <button type="button" aria-label="Cor de destaque" title="Cor de destaque" aria-expanded={colorOpen}
                onClick={() => setColorOpen((value) => !value)}
                className="size-5 shrink-0 rounded-full border-2 border-(--side-flat) ring-1 ring-(--side-line) transition-transform hover:scale-110"
                style={{ backgroundColor: prefs.color }} />
              {colorOpen && <div role="dialog" aria-label="Cor de destaque"
                className="absolute bottom-full right-0 z-50 mb-3 w-[min(17rem,calc(100vw-2rem))] rounded-2xl border border-line bg-card p-4 text-fg shadow-2xl">
                <div className="mb-4 flex items-center justify-between gap-3 whitespace-nowrap"><h2 className="text-sm font-semibold">Cor de destaque</h2><span className="text-xs font-medium text-muted">{selectedAccent.name}</span></div>
                <div className="grid grid-cols-5 items-center justify-items-center gap-3">
                  {accentOptions.map((color) => <button key={color.value} type="button" aria-label={color.name}
                    aria-pressed={prefs.color === color.value} title={color.name}
                    onClick={() => { void savePrefs({ color: color.value }); }}
                    className="size-8 shrink-0 rounded-full border-2 border-card transition-transform hover:scale-110"
                    style={{ backgroundColor: color.value, boxShadow: prefs.color === color.value ? `0 0 0 2px var(--card), 0 0 0 4px ${color.value}` : undefined }} />
                  )}
                </div>
              </div>}
              <button aria-label="Sair" onClick={logout} className="grid place-items-center size-9 rounded-lg text-(--side-muted) hover:bg-(--side-hover)"><LogOut size={18} /></button>
            </div>
          </div>
        </div>
      </aside>
      <div className="flex-1 min-w-0">
        <div className="min-h-full">
          <header className="sticky top-0 z-30 border-b border-line bg-card/90 px-4 py-3 backdrop-blur md:px-7">
            <div className="mx-auto flex w-full max-w-[1280px] items-center justify-between gap-3">
              <div className="min-w-0"><p className="hidden sm:block text-[10px] uppercase tracking-[.2em] text-muted mb-1">{group ?? "SISTEMA"} <span className="mx-1 opacity-40">/</span> {APP_NAME}</p><div className="flex items-baseline gap-3 min-w-0"><h1 className="text-lg font-semibold tracking-tight truncate">{path === "/" ? "Painel" : current?.[1] ?? "Perguntas e Respostas"}</h1>
                <p className="text-xs text-muted truncate max-lg:hidden">{SUB[current?.[0] ?? ""]}</p></div></div>
              <div className="flex items-center gap-2">
                <form role="search" className="hidden md:flex items-center gap-2 rounded-full border border-(--card-line) bg-card px-3" onSubmit={(e) => { e.preventDefault(); router.push(`/library?q=${encodeURIComponent(String(new FormData(e.currentTarget).get("q")).trim())}`); }}>
                  <Search size={14} aria-hidden className="text-muted" /><input name="q" aria-label="Buscar questões" placeholder="Buscar questões..." className="w-40 min-h-9 bg-transparent text-xs" /></form>
                <Button variant="outline" aria-label={`Notificações (${unread} não lidas)`} onClick={openNotes}>
                  <Bell size={16} />{unread > 0 && <span className="text-xs text-primary font-bold">{unread}</span>}</Button>
              </div>
            </div>
          </header>
          <main id="main-content" tabIndex={-1} className="p-4 md:p-6 pb-24 md:pb-8 outline-none">
            <div className="mx-auto w-full max-w-[1280px]">{children}</div>
          </main>
        </div>
      </div>
      <nav aria-label="Atalhos" className="side md:hidden fixed bottom-0 inset-x-0 z-40 grid grid-cols-5 gap-1 p-1 border-t border-(--side-line)" style={{ background: "var(--side-flat)" }}>
        {NAV.filter((n) => MOBILE.includes(n[0])).map(([href, label, Icon]) => <Link key={href} href={href} aria-current={active(href) ? "page" : undefined}
          className={cx(tab, active(href) ? "bg-(--side-active) text-(--side-active-fg) font-semibold" : "text-(--side-muted)")}><Icon size={18} aria-hidden />{SHORT[href] ?? label}</Link>)}
        <button aria-label="Mais opções" onClick={() => setMenu(true)} className={cx(tab, "text-(--side-muted)")}><Menu size={18} aria-hidden />Mais</button>
      </nav>
      <Palette items={[...NAV.map((n) => [n[0], n[1]] as const), ...subjects.map((s) => [`/library?subject=${s.id}`, s.name] as const)]} />
      {menu && <Modal title="Menu" onClose={() => setMenu(false)}><div className="side rounded-xl p-2" style={{ background: "var(--side-flat)" }}>{navigation(false)}<div className="pt-3">{link(SETTINGS, false)}<button onClick={logout} className="flex w-full items-center gap-3 rounded-lg px-3 min-h-10 text-sm text-(--side-muted)"><LogOut size={18} aria-hidden />Sair</button></div></div></Modal>}
      {open && (
        <Modal title="Notificações" onClose={() => { setOpen(false); setNotes(notes.map((n) => ({ ...n, read_at: n.read_at ?? "x" }))); }}>
          {notes.length === 0 ? <p className="text-sm text-muted">Nenhum lembrete por enquanto.</p> : (
            <ul className="space-y-3">{notes.map((n) => <li key={n.id} className="text-sm"><p className="font-medium">{n.title}</p><p className="text-muted">{n.body}</p>
              <time className="text-xs text-muted">{new Date(n.created_at).toLocaleString("pt-BR")}</time></li>)}</ul>)}
        </Modal>
      )}
    </div>
  );
}
