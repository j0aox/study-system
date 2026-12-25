export const WIDGETS = {
  total: "Questões cadastradas", due: "Revisões pendentes", fresh: "Novas disponíveis", today: "Respondidas hoje",
  accuracy: "Taxa de acertos", time: "Tempo estudado", streak: "Sequência de dias", goals: "Progresso das metas",
  evolution: "Evolução do desempenho", bySubject: "Estudo por matéria", hits: "Acertos e erros",
  volume: "Questões por período", hard: "Maiores dificuldades", reviews: "Histórico de revisões",
} as const;
export type WidgetId = keyof typeof WIDGETS;

export type Prefs = {
  theme: "system" | "light" | "dark" | "sepia" | "ocean";
  color: string;
  fontScale: number;
  animations: boolean;
  timezone: string;
  dashboard: { order: WidgetId[]; hidden: WidgetId[] };
  limits: { session: number; newPerDay: number; reviewsPerDay: number };
  fsrs: { retention: number; maxInterval: number; weights: number[] | null };
  study: { showTimer: boolean; collapseExplanation: boolean; shuffle: boolean };
  shortcuts: { flip: string; again: string; hard: string; good: string; easy: string; next: string; prev: string };
  notify: { enabled: boolean; email: boolean; hour: number; days: number[]; review: boolean; goals: boolean };
  autoBackup: "off" | "daily" | "weekly";
};

export const DEFAULT_PREFS: Prefs = {
  theme: "system", color: "#3b5bfd", fontScale: 1, animations: true, timezone: "America/Fortaleza",
  dashboard: { order: Object.keys(WIDGETS) as WidgetId[], hidden: [] },
  limits: { session: 100, newPerDay: 20, reviewsPerDay: 200 },
  fsrs: { retention: 0.9, maxInterval: 36500, weights: null },
  study: { showTimer: true, collapseExplanation: false, shuffle: false },
  shortcuts: { flip: " ", again: "1", hard: "2", good: "3", easy: "4", next: "ArrowRight", prev: "ArrowLeft" },
  notify: { enabled: true, email: false, hour: 18, days: [0, 1, 2, 3, 4, 5, 6], review: true, goals: true },
  autoBackup: "weekly",
};

/** Mescla preferências salvas com os padrões (versões novas ganham campos novos). */
export function mergePrefs(saved: unknown): Prefs {
  const s = (saved && typeof saved === "object" ? saved : {}) as Partial<Prefs>;
  const out = { ...DEFAULT_PREFS } as Record<string, unknown>;
  for (const [k, def] of Object.entries(DEFAULT_PREFS)) {
    const v = (s as Record<string, unknown>)[k];
    if (v === undefined || v === null) continue;
    out[k] = typeof def === "object" && !Array.isArray(def) ? { ...def, ...(v as object) } : v;
  }
  const p = out as Prefs;
  const all = Object.keys(WIDGETS) as WidgetId[];
  const order = p.dashboard.order.filter((w) => all.includes(w));
  p.dashboard = { order: [...order, ...all.filter((w) => !order.includes(w))], hidden: p.dashboard.hidden };
  return p;
}
