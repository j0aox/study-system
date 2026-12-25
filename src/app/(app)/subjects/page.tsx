"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowDown, ArrowUp, Atom, Book, Brain, Calculator, Code, FlaskConical, Gavel, Globe, Languages, Pencil, Trash2 } from "lucide-react";
import { useApp, useLoad } from "@/components/app";
import { button, Button, Card, Empty, Input, Modal, Progress, Select, Title } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { createSession } from "@/lib/study";
import { shuffle } from "@/lib/session";
import { pct, type TopicStat } from "@/lib/stats";
import type { Subject, Topic } from "@/lib/types";

const ICONS = { book: Book, calculator: Calculator, flask: FlaskConical, atom: Atom, brain: Brain, code: Code, law: Gavel, globe: Globe, languages: Languages };

export default function Subjects() {
  const { subjects, topics, prefs, reload, fail, confirm } = useApp();
  const [edit, setEdit] = useState<Partial<Subject>>();
  const [adding, setAdding] = useState("");
  const stats = useLoad(async () => ((await supabase().rpc("topic_stats")).data ?? []) as TopicStat[], [subjects, topics]);

  async function run(p: PromiseLike<{ error: { message: string; code?: string } | null }>) {
    const { error } = await p;
    if (error) fail(new Error(error.code === "23503"
      ? "Há questões vinculadas (inclusive na lixeira ou em histórico). Mova-as para outro lugar na Biblioteca antes de excluir."
      : error.code === "23505" ? "Já existe um item com esse nome." : error.message));
    await reload();
    return !error;
  }
  const db = supabase();
  const agg = (match: (s: TopicStat) => boolean) => (stats.data ?? []).filter(match).reduce((a, s) =>
    ({ q: a.q + s.questions, t: a.t + s.attempts, h: a.h + s.hits }), { q: 0, t: 0, h: 0 });

  async function move(list: Topic[], i: number, d: number) {
    const next = [...list];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    const results = await Promise.all(next.map((t, position) => db.from("topics").update({ position }).eq("id", t.id)));
    const bad = results.find((r) => r.error);
    if (bad?.error) fail(new Error(bad.error.message));
    await reload();
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <section className="flex flex-wrap items-end justify-between gap-4 mb-5">
        <div><p className="eyebrow mb-2">ORGANIZAÇÃO DO CONTEÚDO</p><h2 className="text-3xl font-semibold tracking-tight">Matérias</h2><p className="text-sm text-muted mt-2">Estruture seus estudos por áreas e assuntos.</p></div>
        <Link href="/subjects/new" className={button()}>＋ Nova matéria</Link>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <p className="text-xs text-muted"><b className="text-fg">{subjects.length}</b> matérias cadastradas</p>
        <Link href="/subjects/new" className={button()}>+ Nova matéria</Link>
      </div>
      {!subjects.length && <Empty title="Nenhuma matéria cadastrada.">Crie a primeira para organizar assuntos e questões.</Empty>}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {subjects.map((s) => {
          const list = topics.filter((t) => t.subject_id === s.id);
          const a = agg((x) => x.subject_id === s.id);
          const rate = a.t ? pct(a.h, a.t) : 0;
          return (
            <Card key={s.id} className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="size-3 rounded-full shrink-0 bg-neutral-400 dark:bg-neutral-500" />
                  <Link href={`/library?subject=${s.id}`} className="flex-1 min-w-0 truncate text-sm font-semibold hover:underline">{s.name}</Link>
                  <span className="text-xs font-bold tabular-nums">{rate}%</span>
                  <button aria-label={`Editar ${s.name}`} onClick={() => setEdit(s)} className="p-1 text-muted"><Pencil size={14} /></button>
                </div>
                <p className="text-xs text-muted mt-2">{list.length} assuntos · {a.q} cards</p>
                <div className="mt-2.5"><Progress label={`Acerto em ${s.name}`} percent={rate} /></div>
                <ul className="mt-3 pt-3 border-t border-line space-y-1.5">{list.slice(0, 3).map((t) =>
                  <li key={t.id} className="flex justify-between gap-2 text-xs text-muted"><span className="truncate">• {t.name}</span><span className="tabular-nums">{agg((x) => x.topic_id === t.id).q}</span></li>)}
                  {list.length > 3 && <li className="text-xs text-muted">+{list.length - 3} assunto(s)</li>}</ul>
              </div>
              <div className="space-y-2">
                <button onClick={() => setAdding(s.id)} className="w-full rounded-full border border-dashed border-line py-2 text-xs font-semibold text-primary hover:border-primary">+ Adicionar assunto</button>
                <div className="flex gap-2">
                  <Button className="flex-1" onClick={async () => {
                    const r = await db.from("question_overview").select("id").eq("subject_id", s.id).limit(1000);
                    if (r.error) return fail(new Error(r.error.message));
                    const ids = shuffle(((r.data ?? []) as { id: string }[]).map((x) => x.id));
                    if (!ids.length) return fail(new Error("Esta matéria ainda não tem questões."));
                    createSession("subject", ids, prefs).catch(fail);
                  }}>Estudar</Button>
                  <Link href="/editor/new" className={button("outline", "flex-1")}>+ Pergunta</Link>
                </div>
              </div>
            </Card>);
        })}
      </div>
      {adding && <Modal title="Adicionar assunto" onClose={() => setAdding("")}>
        <form className="space-y-3" onSubmit={async (e) => {
          e.preventDefault();
          const name = String(new FormData(e.currentTarget).get("name")).trim();
          if (name && await run(db.from("topics").insert({ subject_id: adding, name, position: topics.filter((t) => t.subject_id === adding).length }))) setAdding("");
        }}><Input name="name" label="Nome do assunto" required autoFocus /><Button className="w-full">Adicionar</Button></form>
      </Modal>}
      {edit && (
        <Modal title={edit.id ? "Editar matéria" : "Nova matéria"} onClose={() => setEdit(undefined)}>
          <form className="space-y-3" onSubmit={async (e) => {
            e.preventDefault();
            const row = { name: edit.name?.trim(), icon: edit.icon, priority: edit.priority ?? 0, daily_limit: edit.daily_limit ?? null };
            if (await run(edit.id ? db.from("subjects").update(row).eq("id", edit.id) : db.from("subjects").insert({ ...row, position: subjects.length }))) setEdit(undefined);
          }}>
            <Input label="Nome" required autoFocus value={edit.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            <Select label="Ícone" value={edit.icon} onChange={(e) => setEdit({ ...edit, icon: e.target.value })}>
              {Object.keys(ICONS).map((k) => <option key={k}>{k}</option>)}</Select>
            <Input label="Prioridade na revisão (maior vem antes)" type="number" value={edit.priority ?? 0} onChange={(e) => setEdit({ ...edit, priority: Number(e.target.value) })} />
            <Input label="Limite diário desta matéria (vazio = sem limite)" type="number" min={0} value={edit.daily_limit ?? ""} onChange={(e) => setEdit({ ...edit, daily_limit: e.target.value === "" ? null : Number(e.target.value) })} />
            <Button className="w-full">Salvar</Button>
          </form>
          {edit.id && <div className="mt-4 border-t border-line pt-3 space-y-1">
            {topics.filter((t) => t.subject_id === edit.id).map((t, i, list) => <div key={t.id} className="flex items-center gap-1 text-sm">
              <span className="flex-1 truncate">{t.name}</span>
              <Button variant="ghost" aria-label="Subir" disabled={i === 0} onClick={() => move(list, i, -1)}><ArrowUp size={14} /></Button>
              <Button variant="ghost" aria-label="Descer" disabled={i === list.length - 1} onClick={() => move(list, i, 1)}><ArrowDown size={14} /></Button>
              <Button variant="ghost" aria-label={`Excluir assunto ${t.name}`} onClick={async () => { if (await confirm(`Excluir o assunto "${t.name}"?`)) await run(db.from("topics").delete().eq("id", t.id)); }}><Trash2 size={14} /></Button>
            </div>)}
            <Button variant="danger" className="w-full !mt-3" onClick={async () => {
              const id = edit.id!, name = edit.name ?? "";
              setEdit(undefined);
              if (!(await confirm(`Excluir a matéria "${name}" e seus assuntos vazios?`, name))) return;
              const { count } = await db.from("questions").select("id", { count: "exact", head: true }).eq("subject_id", id);
              if (count) return fail(new Error(`A matéria tem ${count} questões (incluindo lixeira). Mova-as antes de excluir.`));
              if (await run(db.from("topics").delete().eq("subject_id", id))) await run(db.from("subjects").delete().eq("id", id));
            }}>Excluir matéria</Button>
          </div>}
        </Modal>
      )}
    </div>
  );
}
