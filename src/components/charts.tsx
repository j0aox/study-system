"use client";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ComposedChart, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { pct, type AnswerDay, type ReviewDay } from "@/lib/stats";
import type { Subject } from "@/lib/types";

const tip = { background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, fontSize: 12, boxShadow: "var(--shadow)" };
const axis = { fontSize: 11, fill: "var(--muted)" };
const bare = { axisLine: false, tickLine: false, tickMargin: 8 };
export type ChartKind = "evolution" | "hits" | "volume" | "bySubject" | "reviews";

export function byDay(answers: AnswerDay[]) {
  const m = new Map<string, { day: string; total: number; correct: number; wrong: number; rate: number; minutes: number }>();
  for (const a of answers) {
    const v = m.get(a.day) ?? { day: a.day, total: 0, correct: 0, wrong: 0, rate: 0, minutes: 0 };
    v.total += a.total; v.correct += a.correct; v.wrong += a.total - a.correct; v.minutes += Number(a.ms) / 60000;
    v.rate = pct(v.correct, v.total);
    m.set(a.day, v);
  }
  return [...m.values()].map((v) => ({ ...v, minutes: Math.round(v.minutes) })).sort((a, b) => a.day.localeCompare(b.day));
}

const short = (day: string) => day.slice(8) + "/" + day.slice(5, 7);
const sum = <T,>(list: T[], f: (x: T) => number) => list.reduce((n, x) => n + f(x), 0);
const Legend = ({ keys }: { keys: [string, string][] }) =>
  <ul className="flex flex-wrap justify-center gap-4 mt-3 text-xs text-muted">{keys.map(([name, color]) => <li key={name} className="flex items-center gap-1.5"><span className="h-1.5 w-3 rounded-full" style={{ background: color }} />{name}</li>)}</ul>;
const ACCENT = "var(--chart-2)", INK = "var(--ink)", GRAY = "var(--track)";

export function Chart({ kind, answers, reviews, subjects }: { kind: ChartKind; answers: AnswerDay[]; reviews: ReviewDay[]; subjects: Subject[] }) {
  const [span, setSpan] = useState(14);
  const days = byDay(answers).slice(-span).map((d) => ({ ...d, label: short(d.day) }));
  const revs = [...reviews].sort((a, b) => a.day.localeCompare(b.day)).slice(-span).map((r) => ({ ...r, label: short(r.day) }));
  const per = subjects.map((s) => ({ label: s.name, total: sum(answers.filter((a) => a.subject_id === s.id), (a) => a.total) })).filter((s) => s.total).sort((a, b) => b.total - a.total);
  if (!(kind === "bySubject" ? per : kind === "reviews" ? revs : days).length) return <p className="h-72 grid place-items-center text-sm text-muted">Sem dados ainda.</p>;

  if (kind === "bySubject") {
    const total = sum(per, (p) => p.total);
    const top = per.length > 3 ? [...per.slice(0, 2), { label: "Demais matérias", total: sum(per.slice(2), (p) => p.total) }] : per;
    const sorted = [...top].sort((a, b) => b.total - a.total);
    const spots = [[92, 100], [187, 62], [178, 148]];
    const fills = [INK, ACCENT, "color-mix(in srgb, var(--muted) 65%, var(--card))"];
    return <div>
      <svg viewBox="0 0 250 200" className="w-full h-56" role="img" aria-label={sorted.map((p) => `${p.label}: ${pct(p.total, total)}%`).join(", ")}>
        {sorted.map((p, i) => { const r = Math.max(28, 92 * Math.sqrt(p.total / total) * (i ? 0.95 : 1.15)); const [x, y] = spots[i];
          return <g key={p.label}><title>{p.label}: {p.total} respostas</title><circle cx={x} cy={y} r={Math.min(r, i ? 48 : 82)} fill={fills[i]} stroke="var(--card)" strokeWidth="3" />
            <text x={x} y={y + 6} textAnchor="middle" fontSize={i ? 15 : 22} fontWeight="700" fill="var(--card)">{pct(p.total, total)}%</text></g>; })}
      </svg>
      <Legend keys={sorted.map((p, i) => [p.label, fills[i]])} />
    </div>;
  }

  const total = sum(days, (d) => d.total);
  const [value, label] = {
    evolution: [pct(sum(days, (d) => d.correct), total) + "%", "de acerto no período"],
    hits: [sum(days, (d) => d.correct), "acertos no período"],
    volume: [total, "respostas no período"],
    reviews: [sum(revs, (r) => r.total), "revisões no período"],
  }[kind];
  const keys: [string, string][] = kind === "evolution" ? [["Respostas", GRAY], ["Acertos", ACCENT], ["Erros", INK]]
    : kind === "hits" ? [["Total", INK], ["Acertos", ACCENT], ["Erros", GRAY]]
    : kind === "volume" ? [["Respostas", ACCENT]] : [["Novas", GRAY], ["Aprendizagem", INK], ["Revisão", ACCENT], ["Total", "var(--muted)"]];
  const common = [<CartesianGrid key="g" stroke="var(--line)" strokeDasharray="4 6" vertical={false} />, <XAxis {...bare} key="x" dataKey="label" tick={axis} minTickGap={12} />,
    <YAxis {...bare} key="y" tick={axis} width={30} allowDecimals={false} tickCount={5} />, <Tooltip key="t" contentStyle={tip} cursor={{ fill: "var(--subtle)", stroke: "var(--line)" }} />];
  const bar = { barSize: span > 14 ? 5 : 9, radius: [3, 3, 0, 0] as [number, number, number, number] };
  return (
    <div>
      <div className="flex items-end justify-between gap-2 mb-3">
        <p><span className="text-3xl font-bold tracking-tight tabular-nums">{value}</span><span className="block text-xs text-muted">{label}</span></p>
        <select aria-label="Período" value={span} onChange={(e) => setSpan(Number(e.target.value))} className="border border-line bg-card px-2 py-1 text-xs">
          <option value={7}>7 dias</option><option value={14}>14 dias</option><option value={30}>30 dias</option></select>
      </div>
      <div className="h-56"><ResponsiveContainer width="100%" height="100%">
        {kind === "evolution" ? (
          <LineChart data={days} margin={{ top: 6, right: 6 }}>{common}
            <Line type="monotone" dataKey="total" name="Respostas" stroke="color-mix(in srgb, var(--fg) 28%, var(--card))" strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="correct" name="Acertos" stroke={ACCENT} strokeWidth={2.5} dot={false} />
            <Line type="monotone" dataKey="wrong" name="Erros" stroke={INK} strokeWidth={2} dot={false} /></LineChart>
        ) : kind === "hits" ? (
          <BarChart data={days} barGap={2}>{common}<Bar {...bar} dataKey="total" name="Total" fill={INK} /><Bar {...bar} dataKey="correct" name="Acertos" fill={ACCENT} /><Bar {...bar} dataKey="wrong" name="Erros" fill={GRAY} /></BarChart>
        ) : kind === "volume" ? (
          <BarChart data={days} margin={{ top: 16 }}>{common}<Bar dataKey="total" name="Respostas" fill={ACCENT} barSize={span > 14 ? 7 : 14} radius={7} background={{ fill: GRAY, radius: 7 }}>
            {span < 30 && <LabelList dataKey="total" position="top" fontSize={10} fill="var(--muted)" />}</Bar></BarChart>
        ) : (
          <ComposedChart data={revs}>{common}
            <Bar dataKey="new" name="Novas" stackId="s" fill={GRAY} barSize={span > 14 ? 7 : 16} />
            <Bar dataKey="learning" name="Aprendizagem" stackId="s" fill={INK} barSize={span > 14 ? 7 : 16} />
            <Bar dataKey="review" name="Revisão" stackId="s" fill={ACCENT} barSize={span > 14 ? 7 : 16} radius={[6, 6, 0, 0]} />
            <Line dataKey="total" name="Total" stroke="var(--muted)" strokeWidth={2} dot={{ r: 3.5, fill: "var(--muted)", strokeWidth: 0 }} /></ComposedChart>
        )}
      </ResponsiveContainer></div>
      <Legend keys={keys} />
    </div>
  );
}

/** Mini gráfico dos cartões de métrica. */
export const Spark = ({ values }: { values: number[] }) => {
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => `${(i * 100) / Math.max(1, values.length - 1)},${30 - (28 * v) / max}`).join(" ");
  return <svg aria-hidden viewBox="0 0 100 32" preserveAspectRatio="none" className="h-8 w-full mt-3 text-primary">
    <polygon points={`0,32 ${pts} 100,32`} fill="currentColor" opacity=".12" /><polyline points={pts} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>;
};
