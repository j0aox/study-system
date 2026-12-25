"use client";
import { useState } from "react";
import { must, useApp, useLoad } from "@/components/app";
import { Button, Card, Input, Modal, Select, Textarea } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";

type Event = { id?: string; title: string; type: string; subject_id: string | null; date: string; start_time: string | null; end_time: string | null; color: string; notes: string };
const COLORS = ["#3b5bdb", "#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#e11d48"];

/** Agenda do dia selecionado, com criação, edição e exclusão de eventos. */
export function Agenda({ date }: { date: string }) {
  const { subjects, fail, confirm } = useApp();
  const [edit, setEdit] = useState<Event>();
  const { data, error, reload } = useLoad(async () => must(await supabase().from("events").select("*").eq("date", date).order("start_time")) as Event[], [date]);
  const set = (patch: Partial<Event>) => setEdit((e) => e && { ...e, ...patch });
  async function run(p: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await p;
    if (error) return fail(new Error(error.message));
    setEdit(undefined); reload();
  }
  return (
    <Card className="space-y-3">
      <div className="flex justify-between items-center"><h2 className="text-sm font-semibold">Agenda</h2>
        <button className="text-xs font-semibold text-primary" onClick={() => setEdit({ title: "", type: "Estudo", subject_id: null, date, start_time: null, end_time: null, color: COLORS[0], notes: "" })}>+ Evento</button></div>
      {error ? <p className="text-xs text-danger">Não foi possível carregar os eventos. Confira se a migração 0004 foi executada.</p>
        : !data?.length ? <p className="text-xs text-muted">Nenhum evento neste dia.</p>
          : data.map((e) => <button key={e.id} onClick={() => setEdit(e)} className="flex w-full items-center gap-3 rounded-xl bg-subtle p-3 text-left">
            <span className="w-1.5 self-stretch rounded-full" style={{ background: e.color }} />
            <span className="min-w-0 text-xs"><span className="block text-muted">{[e.start_time?.slice(0, 5), e.end_time?.slice(0, 5)].filter(Boolean).join(" – ")} {e.type}</span><b className="block truncate">{e.title}</b></span></button>)}
      {edit && <Modal title={edit.id ? "Editar evento" : "Novo evento"} onClose={() => setEdit(undefined)}>
        <form className="space-y-3" onSubmit={(ev) => {
          ev.preventDefault();
          const row = { title: edit.title.trim(), type: edit.type, subject_id: edit.subject_id, date: edit.date, start_time: edit.start_time, end_time: edit.end_time, color: edit.color, notes: edit.notes };
          run(edit.id ? supabase().from("events").update(row).eq("id", edit.id) : supabase().from("events").insert(row));
        }}>
          <Input label="Título" required value={edit.title} onChange={(e) => set({ title: e.target.value })} />
          <div className="grid sm:grid-cols-2 gap-3">
            <Select label="Tipo" value={edit.type} onChange={(e) => set({ type: e.target.value })}>{["Estudo", "Revisão FSRS", "Prova", "Outro"].map((t) => <option key={t}>{t}</option>)}</Select>
            <Select label="Matéria" value={edit.subject_id ?? ""} onChange={(e) => set({ subject_id: e.target.value || null })}><option value="">Nenhuma</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input label="Data" type="date" required value={edit.date} onChange={(e) => set({ date: e.target.value })} />
            <Input label="Início" type="time" value={edit.start_time ?? ""} onChange={(e) => set({ start_time: e.target.value || null })} />
            <Input label="Fim" type="time" value={edit.end_time ?? ""} onChange={(e) => set({ end_time: e.target.value || null })} />
          </div>
          <div role="group" aria-label="Cor" className="flex gap-2">{COLORS.map((c) => <button type="button" key={c} aria-label={c} aria-pressed={edit.color === c} onClick={() => set({ color: c })} className={`size-6 rounded-full ${edit.color === c ? "ring-2 ring-offset-2 ring-fg" : ""}`} style={{ background: c }} />)}</div>
          <Textarea label="Notas" value={edit.notes} onChange={(e) => set({ notes: e.target.value })} />
          <div className="flex justify-between">
            {edit.id ? <Button type="button" variant="danger" onClick={async () => { const id = edit.id!; setEdit(undefined); if (await confirm("Excluir este evento?")) run(supabase().from("events").delete().eq("id", id)); }}>Excluir</Button> : <span />}
            <Button>Salvar</Button></div>
        </form>
      </Modal>}
    </Card>
  );
}
