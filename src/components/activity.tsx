"use client";
import { Card } from "@/components/ui";
import { addDays, pct, streak, weekStart } from "@/lib/stats";

type Day = { day: string; total: number; correct: number };
const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const br = (d: string) => d.split("-").reverse().join("/");

function History({ title, days, group, label }: { title: string; days: Day[]; group: (d: string) => string; label: (k: string) => string }) {
    const m = new Map<string, [number, number]>();
    for (const d of days) {
        const v = m.get(group(d.day)) ?? [0, 0];
        m.set(group(d.day), [v[0] + d.total, v[1] + d.correct]);
    }
    return (
        <Card>
            <p className="eyebrow mb-3">{title}</p>
            <ul className="space-y-3 text-sm">
                {[...m].sort(([a], [b]) => b.localeCompare(a)).slice(0, 8).map(([k, [total, correct]]) => (
                    <li key={k}>
                        <div className="mb-1.5 flex justify-between gap-2">
                            <span className="font-medium">{label(k)}</span>
                            <span className="text-muted">{total} respostas · {pct(correct, total)}%</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-line">
                            <div className="h-full rounded-full bg-success" style={{ width: `${pct(correct, total)}%` }} />
                        </div>
                    </li>
                ))}
            </ul>
        </Card>
    );
}

export function Activity({ days, today }: { days: Day[]; today: string }) {
    const volume = new Map(days.map((d) => [d.day, d.total]));
    const max = Math.max(1, ...volume.values());
    const first = weekStart(addDays(today, -7 * 25));
    const heat = Array.from({ length: 26 * 7 }, (_, i) => addDays(first, i)).filter((d) => d <= today);
    const studied = heat.filter((d) => volume.has(d)).length;
    const current = streak(volume.keys(), today);
    const total = heat.reduce((n, d) => n + (volume.get(d) ?? 0), 0);
    // nome do mês na primeira semana de cada mês
    const month = (w: number) => Number(addDays(first, w * 7 + 6).slice(5, 7)) - 1;
    const cards: [string, string | number][] = [
        ["Sequência atual", `${current} ${current === 1 ? "dia" : "dias"}`],
        ["Dias estudados em 26 semanas", studied],
        ["Respostas em 26 semanas", total],
    ];

    return (
        <>
            <div className="mb-4 grid gap-3 md:grid-cols-3">
                {cards.map(([label, value]) => (
                    <Card key={label}>
                        <p className="eyebrow">{label}</p>
                        <p className="mt-1 text-3xl font-semibold tabular-nums">{value}</p>
                    </Card>
                ))}
            </div>

            <Card className="mb-4 overflow-x-auto">
                <h2 className="mb-4 font-medium">Mapa de atividade · 26 semanas</h2>
                <div className="w-max">
                    <div className="ml-11 grid grid-flow-col auto-cols-[1.5rem] gap-1.5 text-xs text-muted">
                        {Array.from({ length: 26 }, (_, w) => (
                            <span key={w} className="whitespace-nowrap">{w === 0 || month(w) !== month(w - 1) ? MONTHS[month(w)] : ""}</span>
                        ))}
                    </div>
                    <div className="mt-2 flex gap-3">
                        <div className="grid w-8 grid-rows-[repeat(7,1.5rem)] items-center gap-1.5 text-xs text-muted">
                            {["Seg", "", "Qua", "", "Sex", "", ""].map((d, i) => <span key={i}>{d}</span>)}
                        </div>
                        <div className="grid grid-flow-col grid-rows-[repeat(7,1.5rem)] auto-cols-[1.5rem] gap-1.5">
                            {heat.map((d) => {
                                const n = volume.get(d) ?? 0;
                                return (
                                    <div key={d} title={`${br(d)}: ${n} respostas`} className="overflow-hidden rounded-md bg-line">
                                        {n > 0 && <div className="size-full bg-primary" style={{ opacity: 0.25 + 0.75 * (n / max) }} />}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
                <div className="mt-3 flex items-center justify-end gap-1.5 text-xs text-muted">
                    Menos
                    <i className="size-3 rounded-sm bg-line" />
                    {[0.4, 0.7, 1].map((o) => <i key={o} className="size-3 rounded-sm bg-primary" style={{ opacity: o }} />)}
                    Mais
                </div>
            </Card>

            <div className="grid gap-4 md:grid-cols-2">
                <History title="Histórico semanal" days={days} group={weekStart} label={(k) => `Semana de ${br(k)}`} />
                <History title="Histórico mensal" days={days} group={(d) => d.slice(0, 7)} label={br} />
            </div>
        </>
    );
}