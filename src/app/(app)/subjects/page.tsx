"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowDown, ArrowUp, Atom, Book, Brain, Calculator, Code, FlaskConical, Gavel, Globe, Languages, Pencil, Trash2 } from "lucide-react";
import { useApp, useLoad } from "@/components/app";
import { Button, Card, Empty, Input, Modal, Select, Title } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { mastery, pct, type TopicStat } from "@/lib/stats";
import type { Subject, Topic } from "@/lib/types";

const ICONS = { book: Book, calculator: Calculator, flask: FlaskConical, atom: Atom, brain: Brain, code: Code, law: Gavel, globe: Globe, languages: Languages };

export default function Subjects() {
  const { subjects, topics, reload, fail, confirm } = useApp();
  const [edit, setEdit] = useState<Partial<Subject>>();
  const [filter, setFilter] = useState("");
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
  const line = (a: { q: number; t: number; h: number }) => `${a.q} questões · ${a.t ? pct(a.h, a.t) + "% de acerto" : "sem respostas"}`;

  async function move(list: Topic[], i: number, d: number) {
    const next = [...list];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    const results = await Promise.all(next.map((t, position) => db.from("topics").update({ position }).eq("id", t.id)));
    const bad = results.find((r) => r.error);
    if (bad?.error) fail(new Error(bad.error.message));
    await reload();
  }

  return (
    <>
      <Title actions={<Button onClick={() => setEdit({ color: "#4f46e5", icon: "book", priority: 0 })}>Nova matéria</Button>}>Matérias</Title>
      {subjects.length > 0 && <Input placeholder="Filtrar matérias e assuntos" value={filter} onChange={(e) => setFilter(e.target.value)} className="mb-4 sm:max-w-xs" />}
      {!subjects.length && <Empty title="Nenhuma matéria cadastrada.">Crie a primeira para organizar assuntos e questões.</Empty>}
      <div className="grid md:grid-cols-2 2xl:grid-cols-3 gap-4 items-start">
        {subjects.filter((s) => {
          const f = filter.toLowerCase();
          return s.name.toLowerCase().includes(f) || topics.some((t) => t.subject_id === s.id && t.name.toLowerCase().includes(f));
        }).map((s) => {
          const Icon = ICONS[s.icon as keyof typeof ICONS] ?? Book;
          const list = topics.filter((t) => t.subject_id === s.id);
          return (
            <Card key={s.id} className="space-y-3 border-t-4" style={{ borderTopColor: s.color }}>
              <div className="flex items-center gap-3">
                <span className="rounded-lg p-2 text-white" style={{ background: s.color }}><Icon size={18} /></span>
                <div className="flex-1 min-w-0">
                  <Link className="font-medium hover:underline" href={`/library?subject=${s.id}`}>{s.name}</Link>
                  <p className="text-xs text-muted">{line(agg((x) => x.subject_id === s.id))}</p>
                </div>
                <Button variant="ghost" aria-label={`Editar ${s.name}`} onClick={() => setEdit(s)}><Pencil size={16} /></Button>
                <Button variant="ghost" aria-label={`Excluir ${s.name}`} onClick={async () => {
                  if (!(await confirm(`Excluir a matéria "${s.name}" e seus assuntos vazios?`, s.name))) return;
                  // questões impedem a exclusão no banco; assuntos vazios são removidos junto
                  const { count } = await db.from("questions").select("id", { count: "exact", head: true }).eq("subject_id", s.id);
                  if (count) return fail(new Error(`A matéria tem ${count} questões (incluindo lixeira). Mova-as antes de excluir.`));
                  if (await run(db.from("topics").delete().eq("subject_id", s.id))) await run(db.from("subjects").delete().eq("id", s.id));
                }}><Trash2 size={16} /></Button>
              </div>
              <ul className="divide-y divide-line border-t border-line">
                {list.map((t, i) => {
                  const st = (stats.data ?? []).find((x) => x.topic_id === t.id);
                  return (
                    <li key={t.id} className="flex items-center gap-1 text-sm">
                      <Link className="flex-1 min-w-0 hover:underline" href={`/library?subject=${s.id}&topic=${t.id}`}>{t.name}
                        <span className="block text-xs text-muted">{st ? `${line(agg((x) => x.topic_id === t.id))} · ${mastery(st).label}` : "0 questões"}</span></Link>
                      <Button variant="ghost" aria-label="Subir" disabled={i === 0} onClick={() => move(list, i, -1)}><ArrowUp size={14} /></Button>
                      <Button variant="ghost" aria-label="Descer" disabled={i === list.length - 1} onClick={() => move(list, i, 1)}><ArrowDown size={14} /></Button>
                      <Button variant="ghost" aria-label={`Excluir assunto ${t.name}`} onClick={async () => {
                        if (await confirm(`Excluir o assunto "${t.name}"?`)) await run(db.from("topics").delete().eq("id", t.id));
                      }}><Trash2 size={14} /></Button>
                    </li>);
                })}
              </ul>
              <form className="flex gap-2" onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const name = String(new FormData(form).get("name")).trim();
                if (name && await run(db.from("topics").insert({ subject_id: s.id, name, position: list.length }))) form.reset();
              }}><Input name="name" placeholder="Novo assunto" /><Button variant="outline">Adicionar</Button></form>
            </Card>);
        })}
      </div>
      {edit && (
        <Modal title={edit.id ? "Editar matéria" : "Nova matéria"} onClose={() => setEdit(undefined)}>
          <form className="space-y-3" onSubmit={async (e) => {
            e.preventDefault();
            const row = { name: edit.name?.trim(), color: edit.color, icon: edit.icon, priority: edit.priority ?? 0, daily_limit: edit.daily_limit ?? null };
            if (await run(edit.id ? db.from("subjects").update(row).eq("id", edit.id) : db.from("subjects").insert({ ...row, position: subjects.length }))) setEdit(undefined);
          }}>
            <Input label="Nome" required autoFocus value={edit.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            <Input label="Cor" type="color" value={edit.color} onChange={(e) => setEdit({ ...edit, color: e.target.value })} />
            <Select label="Ícone" value={edit.icon} onChange={(e) => setEdit({ ...edit, icon: e.target.value })}>
              {Object.keys(ICONS).map((k) => <option key={k}>{k}</option>)}</Select>
            <Input label="Prioridade na revisão (maior vem antes)" type="number" value={edit.priority ?? 0} onChange={(e) => setEdit({ ...edit, priority: Number(e.target.value) })} />
            <Input label="Limite diário desta matéria (vazio = sem limite)" type="number" min={0} value={edit.daily_limit ?? ""} onChange={(e) => setEdit({ ...edit, daily_limit: e.target.value === "" ? null : Number(e.target.value) })} />
            <Button className="w-full">Salvar</Button>
          </form>
        </Modal>
      )}
    </>
  );
}
