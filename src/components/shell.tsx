"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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
  ["Conteúdo", [["/subjects", "Matérias", BookOpen], ["/library", "Biblioteca", Library], ["/import", "Importar", FileUp]]],
  ["Desempenho", [["/stats", "Estatísticas", BarChart3], ["/errors", "Caderno de erros", NotebookPen], ["/goals", "Metas", Target]]],
] as const;
const SETTINGS = ["/settings", "Configurações", Settings] as const;
type Item = readonly [string, string, typeof Home];
const NAV: Item[] = [...GROUPS.flatMap((g): readonly Item[] => g[1]), SETTINGS];
const MOBILE = ["/", "/today", "/library", "/exams"];

type Note = { id: string; title: string; body: string; read_at: string | null; created_at: string };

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
          <span className="size-2 rounded-full shrink-0 " style={{ background: s.color }} /><span className="truncate">{s.name}</span></Link>)}
      </div>}
    </nav>
  );

  return (
    <div className="min-h-dvh md:flex bg-bg">
      <aside className={cx("side border-r border-line hidden md:flex flex-col shrink-0 p-3 sticky top-0 h-dvh", collapsed ? "w-18" : "w-64")}>
        <div className={cx("flex items-center gap-2 mb-3", collapsed && "justify-center")}>
          {!collapsed && <><span aria-hidden className="grid place-items-center size-8 rounded-lg bg-primary text-white font-bold">{APP_NAME[0]}</span>
            <span className="flex-1 font-semibold truncate">{APP_NAME}</span></>}
          <button aria-label="Recolher menu" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}
            className="grid place-items-center size-9 rounded-lg text-(--side-muted) hover:bg-(--side-hover)"><PanelLeft size={18} /></button>
        </div>
        {!collapsed && <form role="search" className="flex items-center gap-2 rounded-lg border border-(--side-line) bg-(--side-hover) px-3"
          onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; const q = String(new FormData(form).get("q")).trim(); router.push(q ? `/library?q=${encodeURIComponent(q)}` : "/library"); form.reset(); }}>
          <Search size={16} aria-hidden className="text-(--side-muted)" />
          <input name="q" aria-label="Buscar questões" placeholder="Buscar (Ctrl+K)" className="w-full min-h-9 bg-transparent text-sm placeholder:text-(--side-muted)" />
        </form>}
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">{navigation(collapsed)}</div>
        <div className="pt-3 space-y-2">
          {!collapsed && goal && <Link href="/goals" className="block rounded-xl border border-(--side-line) bg-(--side-hover) p-3">
            <span className="flex justify-between text-sm"><span className="font-medium">{goal.title}</span><span className="tabular-nums text-(--side-muted)">{goal.value}/{goal.target}</span></span>
            <span className="block h-1.5 mt-2 rounded-full bg-(--side-line) overflow-hidden"><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (100 * goal.value) / goal.target)}%` }} /></span>
            <span className="block mt-1.5 text-xs truncate text-(--side-muted)">{goal.detail}</span>
          </Link>}
          {link(SETTINGS, collapsed)}
          <div className={cx("flex items-center gap-3 border-t border-(--side-line) pt-3", collapsed ? "justify-center" : "px-1")}>
            {!collapsed && <><span aria-hidden className="grid place-items-center size-8 shrink-0 rounded-full bg-primary text-white text-sm font-semibold uppercase ">{name[0]}</span>
              <span className="flex-1 min-w-0 text-sm"><span className="block truncate font-medium">{name}</span><span className="block truncate text-xs text-(--side-muted)">{user.email}</span></span></>}
            <button aria-label="Sair" onClick={logout} className="grid place-items-center size-9 rounded-lg text-(--side-muted) hover:bg-(--side-hover)"><LogOut size={18} /></button>
          </div>
        </div>
      </aside>
      <div className="flex-1 min-w-0">
        <div className="min-h-full">
          <header className="flex items-center justify-between gap-2 border-b border-line bg-bg/85 px-4 md:px-6 py-2.5 sticky top-0 z-30 backdrop-blur">
            <p className="text-sm text-muted truncate">{group && <span className="max-sm:hidden">{group} <span aria-hidden className="mx-1">›</span></span>}<span className="text-fg font-medium">{current?.[1]}</span></p>
            <div className="flex items-center gap-1">
              <Link href="/today"><Button><ListChecks size={16} />Estudar</Button></Link>
              <Button variant="ghost" aria-label="Alternar tema claro e escuro" onClick={() => savePrefs({ theme: dark() ? "light" : "dark" })}>
                <Sun size={18} className="hidden dark:block" /><Moon size={18} className="dark:hidden" /></Button>
              <Button variant="ghost" aria-label={`Notificações (${unread} não lidas)`} onClick={openNotes}>
                <Bell size={18} />{unread > 0 && <span className="text-xs text-primary font-bold">{unread}</span>}
              </Button>
            </div>
          </header>
          <main className="mx-auto max-w-7xl p-4 md:p-6 lg:p-8 pb-24 md:pb-8">{children}</main>
        </div>
      </div>
      <nav aria-label="Atalhos" className="side md:hidden fixed bottom-0 inset-x-0 z-40 grid grid-cols-5 border-t border-(--side-line)" style={{ background: "var(--side-flat)" }}>
        {NAV.filter((n) => MOBILE.includes(n[0])).map((n) => <div key={n[0]} className="flex justify-center py-1">{link(n, true)}</div>)}
        <div className="flex justify-center py-1"><button aria-label="Mais opções" onClick={() => setMenu(true)} className="grid place-items-center size-10 text-(--side-muted)"><Menu size={18} /></button></div>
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
