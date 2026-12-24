"use client";
import Link from "next/link";
import { useState } from "react";
import { fetchAll, LoadState, useApp, useLoad } from "@/components/app";
import { Badge, Button, Card, Empty, Select, Textarea, Title } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { createSession } from "@/lib/study";
import type { Overview } from "@/lib/types";

/** "Melhorando": já errou, mas acertou na última resposta. Nada sai do caderno ao ser acertado. */
export default function Errors() {
  const { prefs, subjects, topics, fail } = useApp();
  const [subject, setSubject] = useState("");
  const [view, setView] = useState<"all" | "open" | "better" | "problem">("all");
  const [limit, setLimit] = useState(30);
  const { data, error, reload } = useLoad(() => fetchAll<Overview>(() =>
    supabase().from("question_overview").select("*").gt("misses", 0).order("misses", { ascending: false }).order("id")), []);
  if (!data) return <LoadState error={error} retry={reload} />;

  const list = data.filter((q) => (!subject || q.subject_id === subject) &&
    (view === "all" || (view === "open" && !q.last_correct) || (view === "better" && q.last_correct) || (view === "problem" && q.misses >= 3)));
  const byTopic = new Map<string, { subject: string; topic: string | null; misses: number; open: number; ids: string[] }>();
  for (const q of data) {
    const k = `${q.subject_id}:${q.topic_id}`;
    const v = byTopic.get(k) ?? { subject: q.subject_id, topic: q.topic_id, misses: 0, open: 0, ids: [] };
    v.misses += q.misses; v.open += q.last_correct ? 0 : 1; v.ids.push(q.id);
    byTopic.set(k, v);
  }
  const suggestions = [...byTopic.values()].filter((v) => v.ids.length >= 2 || v.misses >= 3).sort((a, b) => b.open - a.open || b.misses - a.misses).slice(0, 4);
  const study = (ids: string[]) => createSession("errors", ids, prefs).catch(fail);

  return (
    <>
      <Title actions={<Button disabled={!list.length} onClick={() => study(list.map((q) => q.id))}>Revisar lista ({list.length})</Button>}>Caderno de erros</Title>
      {!data.length ? <Empty title="Nenhum erro registrado.">Erros em estudos e simulados aparecem aqui automaticamente.</Empty> : <>
        <div className="split"><div>
        <ul className="list">{list.slice(0, limit).map((q) => <li key={q.id}><Card className="!p-3 space-y-2">
          <Link href={`/editor/${q.id}`} className="line-clamp-2 hover:underline">{q.statement}</Link>
          <div className="flex flex-wrap gap-1">
            <Badge color={subjects.find((s) => s.id === q.subject_id)?.color}>{subjects.find((s) => s.id === q.subject_id)?.name}</Badge>
            <Badge>{topics.find((t) => t.id === q.topic_id)?.name ?? "Sem assunto"}</Badge>
            <Badge>{q.misses} erros · {q.hits} acertos</Badge>
            {q.misses >= 3 && <Badge color="#dc2626">Problemática</Badge>}
            {q.last_correct && <Badge color="#16a34a">Melhorando</Badge>}
          </div>
          <details><summary className="cursor-pointer text-sm text-muted">Anotações</summary>
            <Textarea aria-label="Anotações" defaultValue={q.notes} onBlur={async (e) => {
              if (e.target.value === q.notes) return;
              const r = await supabase().from("questions").update({ notes: e.target.value }).eq("id", q.id);
              if (r.error) fail(new Error(r.error.message)); else reload();
            }} /></details>
        </Card></li>)}</ul>
        {list.length > limit && <Button variant="outline" className="mt-3" onClick={() => setLimit(limit + 30)}>Mostrar mais</Button>}
        </div><aside className="space-y-4">
        <div className="grid gap-2">
          <Select aria-label="Matéria" value={subject} onChange={(e) => setSubject(e.target.value)}><option value="">Todas as matérias</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
          <Select aria-label="Situação" value={view} onChange={(e) => setView(e.target.value as typeof view)}>
            <option value="all">Todos os erros</option><option value="open">Ainda errando</option><option value="better">Melhorando</option><option value="problem">Problemáticas (3+ erros)</option></Select>
        </div>
        {suggestions.length > 0 && <Card className="space-y-3"><h2 className="font-medium">Revisões sugeridas</h2>{suggestions.map((s) =>
          <div key={`${s.subject}${s.topic}`} className="flex flex-wrap justify-between gap-2 text-sm items-center">
            <span>{subjects.find((x) => x.id === s.subject)?.name} › {topics.find((t) => t.id === s.topic)?.name ?? "Sem assunto"} — {s.misses} erros, {s.open} ainda em aberto</span>
            <Button variant="outline" onClick={() => study(s.ids)}>Revisar</Button></div>)}</Card>}
        </aside></div>
      </>}
    </>
  );
}
