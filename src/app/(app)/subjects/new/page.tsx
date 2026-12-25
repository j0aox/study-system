"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/app";
import { Button, Card, Input } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";

const COLORS = ["#3b5bdb", "#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#e11d48"];

export default function NewSubject() {
  const { subjects, reload, fail } = useApp();
  const router = useRouter();
  const [name, setName] = useState("");
  const [color, setColor] = useState(COLORS[0]);
  const [list, setList] = useState([""]);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const db = supabase();
    const r = await db.from("subjects").insert({ name: name.trim(), color, icon: "book", priority: 0, position: subjects.length }).select("id").single();
    if (r.error) { setBusy(false); return fail(new Error(r.error.code === "23505" ? "Já existe uma matéria com esse nome." : r.error.message)); }
    const names = [...new Set(list.map((t) => t.trim()).filter(Boolean))];
    if (names.length) {
      const t = await db.from("topics").insert(names.map((n, position) => ({ subject_id: (r.data as { id: string }).id, name: n, position })));
      if (t.error) fail(new Error("Matéria criada, mas os assuntos não foram salvos: " + t.error.message));
    }
    await reload();
    router.push("/subjects");
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <Link href="/subjects" className="text-xs font-medium text-muted">← Voltar para matérias</Link>
      <Card className="!p-6">
        <h2 className="text-base font-semibold mb-4">Adicionar Nova Matéria</h2>
        <form className="space-y-4" onSubmit={save}>
          <Input label="Nome da matéria" required value={name} onChange={(e) => setName(e.target.value)} />
          <div role="group" aria-label="Cor identificadora" className="flex gap-2">{COLORS.map((c) => <button type="button" key={c} aria-label={c} aria-pressed={color === c} onClick={() => setColor(c)} className={`size-6 rounded-full ${color === c ? "ring-2 ring-offset-2 ring-fg" : ""}`} style={{ background: c }} />)}</div>
          <div className="space-y-2">
            <div className="flex justify-between"><span className="text-xs font-semibold">Primeiros assuntos</span><button type="button" className="text-xs font-semibold text-primary" onClick={() => setList([...list, ""])}>+ Assunto</button></div>
            {list.map((v, i) => <div key={i} className="flex gap-2"><Input placeholder={`Assunto ${i + 1}`} value={v} onChange={(e) => setList(list.map((x, n) => (n === i ? e.target.value : x)))} />
              <Button type="button" variant="ghost" aria-label="Remover assunto" disabled={list.length === 1} onClick={() => setList(list.filter((_, n) => n !== i))}>✕</Button></div>)}
          </div>
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => router.push("/subjects")}>Cancelar</Button><Button disabled={busy}>Criar matéria</Button></div>
        </form>
      </Card>
    </div>
  );
}
