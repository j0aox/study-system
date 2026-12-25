"use client";
import Link from "next/link";
import { Fragment, useState } from "react";
import { BookOpen, ChevronRight, CircleCheck, CircleDashed, FileText, TrendingUp, TriangleAlert } from "lucide-react";
import { LoadState, fetchAll, useApp, useLoad } from "@/components/app";
import { Button, Card, Stats as StatStrip } from "@/components/ui";
import { createSession } from "@/lib/study";
import { supabase } from "@/lib/supabase/client";
import { pct, type TopicStat } from "@/lib/stats";

type Row = { id: string; statement: string; subject_id: string; topic_id: string | null; tags: string[]; attempts: number; hits: number };
type Sum = { attempts: number; hits: number };

const sum = (rows: Sum[]) => rows.reduce((s, r) => ({ attempts: s.attempts + r.attempts, hits: s.hits + r.hits }), { attempts: 0, hits: 0 });
const tone = (p: number) => (p >= 80 ? "var(--success)" : p >= 60 ? "var(--warning)" : "var(--danger)");
const answers = (n: number) => `${n} ${n === 1 ? "resposta" : "respostas"}`;

const GROUPS = [
  { title: "Precisam de revisão", Icon: TriangleAlert, color: "var(--danger)", match: (a: number, p: number) => a > 0 && p < 60 },
  { title: "Em desenvolvimento", Icon: TrendingUp, color: "var(--warning)", match: (a: number, p: number) => a > 0 && p >= 60 && p < 80 },
  { title: "Indo bem", Icon: CircleCheck, color: "var(--success)", match: (a: number, p: number) => a > 0 && p >= 80 },
  { title: "Ainda não estudados", Icon: CircleDashed, color: "var(--muted)", match: (a: number) => a === 0 },
];

function Score({ attempts, hits }: Sum) {
  if (!attempts) return <span className="text-muted">—</span>;
  const p = pct(hits, attempts), c = tone(p);
  return (
    <span className="flex items-center gap-2.5">
      <span className="w-12 rounded-md py-1 text-center text-xs font-semibold"
        style={{ background: `color-mix(in srgb,${c} 12%,var(--card))`, color: `color-mix(in srgb,${c} 65%,var(--fg))` }}>{p}%</span>
      <span className="h-2 w-28 overflow-hidden rounded-full bg-subtle max-sm:hidden">
        <span className="block h-full rounded-full transition-all" style={{ width: `${p}%`, background: c }} />
      </span>
    </span>
  );
}

/** Primeira célula de uma linha que abre e fecha. O clique é tratado pela linha inteira. */
const Toggle = ({ open, children }: { open: boolean; children: React.ReactNode }) =>
  <button type="button" aria-expanded={open} className="flex w-full items-center gap-2.5 text-left">
    <ChevronRight size={16} aria-hidden className={`shrink-0 text-muted transition-transform ${open ? "rotate-90" : ""}`} />{children}
  </button>;

export function Subtopics({ topics: stats }: { topics: TopicStat[] }) {
  const { prefs, subjects, topics } = useApp();
  const [problem, setProblem] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [open, setOpen] = useState<string[]>([]);
  const isOpen = (k: string) => open.includes(k);
  const toggle = (k: string) => setOpen((list) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k]));
  const { data, error, reload } = useLoad(() => fetchAll<Row>(() =>
    supabase().from("question_overview").select("id,statement,subject_id,topic_id,tags,attempts,hits").order("id")), []);
  if (!data) return <LoadState error={error} retry={reload} />;

  const chapters = stats.map((t) => {
    const questions = data.filter((q) => q.subject_id === t.subject_id && q.topic_id === t.topic_id);
    const names = [...new Set(questions.flatMap((q) => q.tags.length ? q.tags : ["Sem etiqueta"]))];
    const tags = names.map((name) => {
      const list = questions.filter((q) => name === "Sem etiqueta" ? !q.tags.length : q.tags.includes(name));
      return { name, ids: list.map((q) => q.id), questions: list, ...sum(list) };
    }).sort((a, b) => (a.attempts ? a.hits / a.attempts : 2) - (b.attempts ? b.hits / b.attempts : 2) || b.attempts - a.attempts);
    const name = topics.find((x) => x.id === t.topic_id)?.name ?? "Sem assunto";
    return { key: `${t.subject_id}-${t.topic_id}`, stat: t, name, tags };
  });
  const visible = chapters.filter((c) => showAll || c.stat.attempts > 0);

  const real = chapters.flatMap((c) => c.tags.filter((t) => t.name !== "Sem etiqueta").map((t) => ({ ...t, chapter: c.name })));
  const practiced = real.filter((t) => t.attempts);
  const weak = practiced.filter((t) => pct(t.hits, t.attempts) < 60).sort((a, b) => a.hits / a.attempts - b.hits / b.attempts);
  const all = sum(data);

  return (
    <>
      <StatStrip className="grid-cols-1 sm:grid-cols-3" items={[
        ["Acerto geral", all.attempts ? `${pct(all.hits, all.attempts)}%` : "—"],
        ["Sub-assuntos estudados", `${practiced.length} de ${real.length}`],
        ["Para revisar", weak.length]]} />

      <Card className="mb-4 overflow-x-auto">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-medium">Sub-assuntos estudados</h2>
          <label className="flex min-h-10 items-center gap-2 text-sm text-muted">
            <input type="checkbox" className="size-4 accent-(--primary)" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
            Mostrar não estudados
          </label>
        </div>
        <table className="w-full text-sm">
          <thead><tr><th>Matéria / assunto / sub-assunto</th><th>Acerto</th><th>Respostas</th></tr></thead>
          <tbody>
            {subjects.map((s) => {
              const own = visible.filter((c) => c.stat.subject_id === s.id);
              if (!own.length) return null;
              const total = sum(own.map((c) => c.stat));
              return (
                <Fragment key={s.id}>
                  <tr className="cursor-pointer" onClick={() => toggle(s.id)}>
                    <td className="font-semibold"><Toggle open={isOpen(s.id)}><BookOpen size={18} className="shrink-0 text-primary" aria-hidden />{s.name}</Toggle></td>
                    <td><Score {...total} /></td>
                    <td className="text-xs text-muted">{answers(total.attempts)}</td>
                  </tr>
                  {isOpen(s.id) && own.map((c) => (
                    <Fragment key={c.key}>
                      <tr className="cursor-pointer" onClick={() => toggle(c.key)}>
                        <td className="pl-7! font-medium"><Toggle open={isOpen(c.key)}><FileText size={16} className="shrink-0 text-primary" aria-hidden />{c.name}</Toggle></td>
                        <td><Score attempts={c.stat.attempts} hits={c.stat.hits} /></td>
                        <td className="text-xs text-muted">{answers(c.stat.attempts)}</td>
                      </tr>
                      {isOpen(c.key) && GROUPS.map(({ title, Icon, color, match }) => {
                        const list = c.tags.filter((t) => match(t.attempts, pct(t.hits, t.attempts)));
                        if (!list.length || (!showAll && title === "Ainda não estudados")) return null;
                        return (
                          <Fragment key={title}>
                            <tr>
                              <td colSpan={3} className="pl-7! text-xs font-semibold" style={{ color }}>
                                <span className="flex items-center gap-2"><Icon size={14} aria-hidden />{title} ({list.length})</span>
                              </td>
                            </tr>
                            {list.map((t) => {
                              const key = `${c.key}-${t.name}`;
                              return (
                                <Fragment key={t.name}>
                                  <tr className="cursor-pointer" onClick={() => toggle(key)}>
                                    <td className="pl-11!"><Toggle open={isOpen(key)}><Icon size={16} className="shrink-0" style={{ color }} aria-hidden />{t.name}</Toggle></td>
                                    <td><Score attempts={t.attempts} hits={t.hits} /></td>
                                    <td className="text-xs text-muted">{answers(t.attempts)}</td>
                                  </tr>
                                  {isOpen(key) && t.questions.map((q) => (
                                    <tr key={q.id}>
                                      <td className="pl-20!"><Link href={`/editor/${q.id}`} className="line-clamp-2 text-muted hover:text-fg hover:underline">{q.statement}</Link></td>
                                      <td><Score attempts={q.attempts} hits={q.hits} /></td>
                                      <td className="text-xs text-muted">{answers(q.attempts)}</td>
                                    </tr>
                                  ))}
                                </Fragment>
                              );
                            })}
                          </Fragment>
                        );
                      })}
                    </Fragment>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {!visible.length && <p className="py-6 text-center text-sm text-muted">Nenhum assunto estudado ainda.</p>}
      </Card>

      {weak[0] && <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow">Revisar primeiro</p>
          <p className="mt-1 font-semibold">{weak[0].name}</p>
          <p className="text-sm text-muted">{weak[0].chapter} · {pct(weak[0].hits, weak[0].attempts)}% de acerto em {answers(weak[0].attempts)}</p>
          {problem && <p role="alert" className="mt-1 text-sm text-danger">{problem}</p>}
        </div>
        <Button onClick={() => createSession("topic", weak[0].ids, prefs).catch((e) => setProblem(e.message))}>
          Praticar este sub-assunto
        </Button>
      </Card>}
    </>
  );
}