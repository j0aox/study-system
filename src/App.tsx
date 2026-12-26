import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ConfigProvider, Progress, Segmented, Tooltip } from "antd";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from "recharts";
import {
  RiAddLine, RiArrowLeftLine, RiArrowRightLine, RiArrowRightSLine,
  RiBarChartBoxLine, RiBookOpenLine, RiCheckLine, RiCloseLine,
  RiEyeLine, RiFileList3Line, RiFlashlightLine,
  RiHome5Line, RiMenuLine, RiPlayFill,
  RiSearchLine,
  RiTimeLine, RiBookmarkLine, RiCheckDoubleLine,
  RiLogoutBoxRLine, RiNotification3Line, RiSparkling2Line
} from "@remixicon/react";
import { ActionButton } from "./components/ui/action-button";
import { dedupeKey, parseFile, guessMapping, fieldNames, convert, FIELD_LABELS, MAX_FILE_BYTES, type Field, type Mapping, type Raw, type Item } from "./lib/importer";
import { supabase } from "./lib/supabase";
import { review as scheduleReview, affectsSchedule } from "./lib/fsrs";
import { mergePrefs } from "./lib/prefs";
import { createBackup, download, readBackup, restoreBackup } from "./lib/backup-client";
import { MAX_BACKUP_FILE_BYTES } from "./lib/backup";
import type { CardRow, SessionKind } from "./lib/types";
import { Activity, BookOpen, BookMarked, CalendarDays, ChartNoAxesColumn, CircleHelp, FileQuestion, FolderOpen, LayoutDashboard, Settings2, Sun, Moon, Upload, Flag, Target, Trash2 } from "lucide-react";

type Page = "Painel" | "Meu dia" | "Simulados" | "Calendário" | "Matérias" | "Questões" | "Biblioteca" | "Importar" | "Estatísticas" | "Caderno de erros" | "Metas" | "Lixeira" | "Configurações";
type Theme = "light" | "dark";
type Accent = "laranja" | "lavanda" | "petroleo" | "orquidea" | "ardosia";
const accentOptions: { id: Accent; label: string; color: string }[] = [
  { id: "laranja", label: "Laranja", color: "#c2410c" },
  { id: "lavanda", label: "Lavanda", color: "#6d4bd8" },
  { id: "petroleo", label: "Petróleo", color: "#0f6b73" },
  { id: "orquidea", label: "Orquídea", color: "#a3248f" },
  { id: "ardosia", label: "Ardósia", color: "#475569" },
];
type Question = { subject: string; topic: string; kind: "Múltipla escolha" | "Flashcard"; prompt: string; options?: string[]; answer: number; explanation: string; front?: string; back?: string; id?: string; subject_id?: string; topic_id?: string | null; optionIds?: string[]; cardState?: CardRow | null };
type ExamQuestion = Question & { id: string; optionIds: string[] };
type ExamHistory = { id: string; title: string; started_at: string; elapsed_s: number; time_limit_s: number | null; items: { question_id: string; selected: string | null; correct: boolean | null; position: number; questions?: { statement: string; subjects?: { name: string } | null; topics?: { name: string } | null } | null }[] };
type WorkspaceQuestion = { id: string; type: "mcq" | "flashcard"; statement: string; back: string; options: { id: string; text: string }[]; correct_option: string | null; explanation: string; notes: string; subject_id: string; topic_id: string | null; tags: string[]; difficulty: number; source: string; favorite: boolean; dedupe_key: string; created_at: string; subjects?: { name: string } | null; topics?: { name: string } | null };
type WorkspaceTopic = { id: string; subject_id: string; name: string; position: number };
type TrashQuestion = { id: string; type: "mcq" | "flashcard"; statement: string; deleted_at: string; subjects?: { name: string } | null };
type QuestionDraft = { id?: string; type: "mcq" | "flashcard"; statement: string; back: string; options: string[]; correctIndex: number; explanation: string; subject_id: string; topic_id: string; tags: string; difficulty: number; source: string };
type ImportRow = Item & { skip: boolean; duplicate: boolean; sourceLine: number };
type ImportHistoryRow = { id: string; filename: string; format: string; total: number; imported: number; errors: unknown[]; status: string; created_at: string };
const emptyQuestionDraft = (): QuestionDraft => ({ type: "mcq", statement: "", back: "", options: ["", "", "", ""], correctIndex: 0, explanation: "", subject_id: "", topic_id: "", tags: "", difficulty: 2, source: "manual" });
type WorkspaceError = { question_id: string; answered_at: string; questions: { statement: string; subject_id: string; topic_id: string | null; subjects?: { name: string } | null; topics?: { name: string } | null } | null };

type DashboardSubject = { id: string; name: string; color: string; count: number; due: number; topics: number; answered: number; correct: number; accuracy: number | null };
type DashboardSnapshot = { pendingReviews: number; accuracy: number | null; studyMinutes: number; todayAnswered: number; activeDays: { date: string; count: number }[]; currentStreak: number; longestStreak: number; totalActiveDays: number; subjects: DashboardSubject[]; chart: { month: string; revisoes: number; novas: number; respostas: number }[] };
const navGroups = [
  { title: "Estudar", icon: Activity, items: [{ name: "Painel", icon: LayoutDashboard }, { name: "Meu dia", icon: Sun }, { name: "Simulados", icon: FileQuestion }, { name: "Calendário", icon: CalendarDays }] },
  { title: "Conteúdo", icon: BookOpen, items: [{ name: "Matérias", icon: FolderOpen }, { name: "Questões", icon: CircleHelp }, { name: "Biblioteca", icon: BookMarked }, { name: "Importar", icon: Upload }] },
  { title: "Desempenho", icon: ChartNoAxesColumn, items: [{ name: "Estatísticas", icon: ChartNoAxesColumn }, { name: "Caderno de erros", icon: Flag }, { name: "Metas", icon: Target }] },
  { title: "Sistema", icon: Settings2, items: [{ name: "Lixeira", icon: Trash2 }, { name: "Configurações", icon: Settings2 }] },
] as const;

const isPage = (value: string | null): value is Page => Boolean(value && navGroups.some(group => group.items.some(item => item.name === value)));
const pageFromLocation = (): Page | null => {
  const route = decodeURIComponent(window.location.hash.slice(1).replace(/^\//, ""));
  return isPage(route) ? route : null;
};
const pageHash = (page: Page) => `#/${encodeURIComponent(page)}`;

function App({ onSignOut, displayName }: { onSignOut: () => Promise<void>; displayName: string }) {
  const [page, setPage] = useState<Page>(() => {
    const routePage = pageFromLocation();
    if (routePage) return routePage;
    const saved = window.localStorage.getItem("study-system:page");
    return isPage(saved) ? saved : "Painel";
  });
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const [theme, setTheme] = useState<Theme>(() => window.localStorage.getItem("study-system:theme") === "dark" ? "dark" : "light");
  const [accent, setAccent] = useState<Accent>(() => {
    const saved = window.localStorage.getItem("study-system:accent");
    return accentOptions.some(option => option.id === saved) ? saved as Accent : "laranja";
  });
  const [accentPickerOpen, setAccentPickerOpen] = useState(false);
  const accentTriggerRef = useRef<HTMLButtonElement | null>(null);
  const accentPopupRef = useRef<HTMLDivElement | null>(null);
  const [accentPopupPosition, setAccentPopupPosition] = useState({ top: 0, left: 0 });
  const selectedAccentIndex = accentOptions.findIndex(option => option.id === accent);
  const centeredAccentOptions = accentOptions.map((_, index) => accentOptions[(selectedAccentIndex + index - 2 + accentOptions.length) % accentOptions.length]);

  useLayoutEffect(() => {
    if (!accentPickerOpen) return;
    const updatePosition = () => {
      const trigger = accentTriggerRef.current;
      const popup = accentPopupRef.current;
      if (!trigger || !popup) return;
      const triggerRect = trigger.getBoundingClientRect();
      const popupRect = popup.getBoundingClientRect();
      const margin = 12;
      const left = Math.max(margin, Math.min(triggerRect.left + triggerRect.width / 2 - popupRect.width / 2, window.innerWidth - popupRect.width - margin));
      const top = Math.max(margin, triggerRect.top - popupRect.height - 10);
      setAccentPopupPosition({ top, left });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [accentPickerOpen]);

  useEffect(() => {
    if (!accentPickerOpen) return;
    const closeOnOutsidePress = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (accentTriggerRef.current?.contains(target) || accentPopupRef.current?.contains(target)) return;
      setAccentPickerOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAccentPickerOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsidePress);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePress);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [accentPickerOpen]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [eventOpen, setEventOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [eventSaving, setEventSaving] = useState(false);
  const [toast, setToast] = useState("");
  const [dashboardData, setDashboardData] = useState<DashboardSnapshot | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardRefresh, setDashboardRefresh] = useState(0);
  const [dashboardError, setDashboardError] = useState("");
  const [selectedDay, setSelectedDay] = useState(() => new Date().getDate());
  const [dailyGoal, setDailyGoal] = useState(() => Number(window.localStorage.getItem("study-system:daily-goal")) || 30);
  const [dashboardCustomizeOpen, setDashboardCustomizeOpen] = useState(false);
  const [dashboardDraftOrder, setDashboardDraftOrder] = useState<string[]>([]);
  const [draggedDashboardId, setDraggedDashboardId] = useState<string | null>(null);
  const [dragOverDashboardId, setDragOverDashboardId] = useState<string | null>(null);
  const [selectedDashboardId, setSelectedDashboardId] = useState<string | null>(null);
  const activityScrollRef = useRef<HTMLDivElement | null>(null);
  const todayActivityRef = useRef<HTMLSpanElement | null>(null);
  const [dashboardCompact, setDashboardCompact] = useState(() => window.localStorage.getItem("study-system:dashboard-compact") === "true");
  const [dashboardVisible, setDashboardVisible] = useState<string[]>(() => {
    try { const saved = JSON.parse(window.localStorage.getItem("study-system:dashboard-visible") || '["priorities","weekly","consistency","agenda","subjects","focus","performance","insights"]'); return window.localStorage.getItem("study-system:dashboard-insights-v1") === "true" ? saved : Array.from(new Set([...saved, "insights"])); }
    catch { return ["priorities","weekly","consistency","agenda","subjects","focus","performance","insights"]; }
  });
  const [dashboardDraftVisible, setDashboardDraftVisible] = useState<string[]>([]);
  const [dashboardMetricOrder, setDashboardMetricOrder] = useState<string[]>(() => { try { return JSON.parse(window.localStorage.getItem("study-system:dashboard-metric-order") || '["review","activity","library"]'); } catch { return ["review","activity","library"]; } });
  const [dashboardDraftMetricOrder, setDashboardDraftMetricOrder] = useState<string[]>([]);
  const [draggedMetricId, setDraggedMetricId] = useState<string | null>(null);
  const [dragOverMetricId, setDragOverMetricId] = useState<string | null>(null);
  const [dashboardOrder, setDashboardOrder] = useState<string[]>(() => {
    try { const saved = JSON.parse(window.localStorage.getItem("study-system:dashboard-order") || '["priorities","weekly","consistency","agenda","subjects","focus","performance","insights"]'); return window.localStorage.getItem("study-system:dashboard-insights-v1") === "true" ? saved : Array.from(new Set([...saved, "insights"])); }
    catch { return ["priorities","weekly","consistency","agenda","subjects","focus","performance","insights"]; }
  });
  const [monthView, setMonthView] = useState(false);
  const [chartView, setChartView] = useState<"chart" | "table">("chart");
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [builderTab, setBuilderTab] = useState("Matérias");
  const [session, setSession] = useState(false);
  const [sessionQuestions, setSessionQuestions] = useState<Question[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [activeSessionKind, setActiveSessionKind] = useState<SessionKind>("review");
  const sessionStartedAt = useRef(0);
  const sessionQuestionStartedAt = useRef(0);
  const [sessionIndex, setSessionIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [sessionRating, setSessionRating] = useState<string | null>(null);
  const [examMode, setExamMode] = useState<"setup" | "running" | "result">("setup");
  const [examIndex, setExamIndex] = useState(0);
  const [examAnswers, setExamAnswers] = useState<Record<number, number>>({});
  const [examMarked, setExamMarked] = useState<number[]>([]);
  const [examDuration, setExamDuration] = useState("30");
  const [examCount, setExamCount] = useState("20");
  const [examName, setExamName] = useState("Revisão de Nutrição");
  const [examSaving, setExamSaving] = useState(false);
  const [examSavedId, setExamSavedId] = useState<string | null>(null);
  const [examHistory, setExamHistory] = useState<ExamHistory[]>([]);
  const [examHistoryLoading, setExamHistoryLoading] = useState(true);
  const [backupBusy, setBackupBusy] = useState(false);
  const [restoreMode, setRestoreMode] = useState<"merge" | "replace">("merge");
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const [importHistory, setImportHistory] = useState<ImportHistoryRow[]>([]);
  const [importHistoryLoading, setImportHistoryLoading] = useState(true);
  const [examSubject, setExamSubject] = useState("Todas as matérias");
  const [examTopic, setExamTopic] = useState("all");
  const [secondsLeft, setSecondsLeft] = useState(1800);
  const [eventTitle, setEventTitle] = useState("");
  const [eventType, setEventType] = useState("Estudo");
  const [eventTime, setEventTime] = useState("14:00");
  const [agendaDate, setAgendaDate] = useState(() => { const now = new Date(); return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-"); });
  const [eventDate, setEventDate] = useState(() => { const now = new Date(); return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-"); });
  const [savedEvents, setSavedEvents] = useState<{ id: string; date: string; title: string; time: string; type: string }[]>([]);
  const [sessionLimit, setSessionLimit] = useState("20");
  const [sessionOrder, setSessionOrder] = useState("Urgência FSRS");
  const [sessionType, setSessionType] = useState("Todos");
  const [subjectSearch, setSubjectSearch] = useState("");
  const [selectedSubjectName, setSelectedSubjectName] = useState<string | null>(null);
  const [subjectEditor, setSubjectEditor] = useState<{ id?: string; name: string; color: string } | null>(null);
  const [subjectSaving, setSubjectSaving] = useState(false);
  const [topicEditor, setTopicEditor] = useState<{ subject_id: string; name: string } | null>(null);
  const [topicSaving, setTopicSaving] = useState(false);
  const [questionSearch, setQuestionSearch] = useState("");
  const [questionKindFilter, setQuestionKindFilter] = useState("Todas");
  const [questionSubjectFilter, setQuestionSubjectFilter] = useState("Todas");
  const [questionTopicFilter, setQuestionTopicFilter] = useState("Todos");
  const [questionDifficultyFilter, setQuestionDifficultyFilter] = useState("Todas");
  const [questionFavoriteFilter, setQuestionFavoriteFilter] = useState("Todas");
  const [questionTagFilter, setQuestionTagFilter] = useState("Todas");
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<Set<string>>(new Set());
  const [bulkSubjectTarget, setBulkSubjectTarget] = useState("");
  const [bulkTopicTarget, setBulkTopicTarget] = useState("");
  const [bulkQuestionsBusy, setBulkQuestionsBusy] = useState(false);
  const [librarySearch, setLibrarySearch] = useState("");
  const [weeklyGoal, setWeeklyGoal] = useState(() => Number(window.localStorage.getItem("study-system:weekly-goal")) || 120);
  const [goalPreferences, setGoalPreferences] = useState<Record<string, unknown>>({});
  const [goalPreferencesLoaded, setGoalPreferencesLoaded] = useState(false);
  const [importFileName, setImportFileName] = useState("");
  const [importPreview, setImportPreview] = useState<{ count: number; error: string } | null>(null);
  const [questionEditor, setQuestionEditor] = useState<QuestionDraft | null>(null);
  const [questionSaving, setQuestionSaving] = useState(false);
  const [importData, setImportData] = useState<{ name: string; format: "json" | "csv"; records: Raw[] } | null>(null);
  const [importMapping, setImportMapping] = useState<Mapping>({});
  const [importRows, setImportRows] = useState<ImportRow[]>([]);
  const [importExisting, setImportExisting] = useState<Set<string>>(new Set());
  const [importSubject, setImportSubject] = useState("");
  const [importTopic, setImportTopic] = useState("");
  const [importBusy, setImportBusy] = useState(false);
  const [importSourceLines, setImportSourceLines] = useState<number[]>([]);
  const [workspaceQuestions, setWorkspaceQuestions] = useState<WorkspaceQuestion[]>([]);
  const [workspaceTopics, setWorkspaceTopics] = useState<WorkspaceTopic[]>([]);
  const [trashQuestions, setTrashQuestions] = useState<TrashQuestion[]>([]);
  const [trashLoading, setTrashLoading] = useState(true);
  const [workspaceQuestionsLoading, setWorkspaceQuestionsLoading] = useState(true);
  const [workspaceErrors, setWorkspaceErrors] = useState<WorkspaceError[]>([]);
  const [workspaceErrorsLoading, setWorkspaceErrorsLoading] = useState(true);




  useEffect(() => {
    if (!supabase) { setGoalPreferencesLoaded(true); return; }
    let active = true;
    void supabase.from("preferences").select("data").maybeSingle().then(({ data, error }) => {
      if (!active) return;
      if (error) notify("Não foi possível carregar suas metas sincronizadas: " + error.message);
      const saved = (data?.data ?? {}) as Record<string, unknown>;
      setGoalPreferences(saved);
      if (typeof saved.daily_goal === "number" && saved.daily_goal > 0) setDailyGoal(saved.daily_goal);
      if (typeof saved.weekly_goal === "number" && saved.weekly_goal > 0) setWeeklyGoal(saved.weekly_goal);
      if (typeof saved.session_order === "string") setSessionOrder(saved.session_order);
      if (typeof saved.session_limit === "string") setSessionLimit(saved.session_limit);
      setGoalPreferencesLoaded(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client || !goalPreferencesLoaded) return;
    const timer = window.setTimeout(() => {
      void client.from("preferences").upsert({
        data: { ...goalPreferences, daily_goal: dailyGoal, weekly_goal: weeklyGoal },
        updated_at: new Date().toISOString(),
      }).then(({ error }) => { if (error) notify("Não foi possível sincronizar suas metas: " + error.message); });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [dailyGoal, weeklyGoal, goalPreferences, goalPreferencesLoaded]);

  useEffect(() => {
    void refreshImportHistory().catch(error => { setImportHistoryLoading(false); notify(error instanceof Error ? error.message : "Não foi possível carregar o histórico de importações."); });
  }, []);

  useEffect(() => {
    void refreshTrash().catch(error => { setTrashLoading(false); notify(error instanceof Error ? error.message : "Não foi possível carregar a lixeira."); });
  }, []);

  useEffect(() => {
    void refreshExamHistory().catch(error => { setExamHistoryLoading(false); notify(error instanceof Error ? error.message : "Não foi possível carregar o histórico de simulados."); });
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void supabase.from("events").select("id,date,title,start_time,type").order("date").order("start_time")
      .then(({ data, error }) => {
        if (!active) return;
        if (error) { notify("Não foi possível carregar a agenda: " + error.message); return; }
        setSavedEvents((data ?? []).map(event => ({
          id: event.id, date: event.date, title: event.title, time: event.start_time?.slice(0, 5) ?? "—", type: event.type,
        })));
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client) { setWorkspaceQuestionsLoading(false); setWorkspaceErrorsLoading(false); return; }
    let active = true;
    const loadQuestions = async () => {
      const { data, error } = await client.from("questions")
        .select("id,type,statement,back,options,correct_option,explanation,notes,subject_id,topic_id,tags,difficulty,source,favorite,dedupe_key,created_at,subjects(name),topics(name)")
        .is("deleted_at", null).order("created_at", { ascending: false }).limit(5000);
      if (!active) return;
      if (error) { setWorkspaceQuestionsLoading(false); return; }
      setWorkspaceQuestions((data ?? []) as unknown as WorkspaceQuestion[]);
      setWorkspaceQuestionsLoading(false);
    };
    const loadErrors = async () => {
      const { data, error } = await client.from("answers")
        .select("question_id,answered_at,questions!inner(statement,subject_id,topic_id,subjects(name),topics(name))")
        .eq("correct", false).order("answered_at", { ascending: false }).limit(100);
      if (!active) return;
      if (error) { setWorkspaceErrorsLoading(false); return; }
      setWorkspaceErrors((data ?? []) as unknown as WorkspaceError[]);
      setWorkspaceErrorsLoading(false);
    };
    void loadQuestions();
    void loadErrors();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    window.localStorage.setItem("study-system:theme", theme);
  }, [theme]);

  useEffect(() => {
    window.localStorage.setItem("study-system:accent", accent);
  }, [accent]);

  useEffect(() => {
    window.localStorage.setItem("study-system:daily-goal", String(dailyGoal));
  }, [dailyGoal]);

  useEffect(() => {
    window.localStorage.setItem("study-system:dashboard-insights-v1", "true");
  }, []);

  useEffect(() => {
    if (window.localStorage.getItem("study-system:dashboard-layout-v2") === "true") return;
    setDashboardVisible(current => Array.from(new Set([...current, "weekly"])));
    setDashboardOrder(current => current.includes("weekly") ? current : [...current.slice(0, 4), "weekly", ...current.slice(4)]);
    window.localStorage.setItem("study-system:dashboard-layout-v2", "true");
  }, []);

  useEffect(() => {
    if (window.localStorage.getItem("study-system:dashboard-layout-v3") === "true") return;
    setDashboardVisible(current => Array.from(new Set([...current, "priorities"])));
    setDashboardOrder(current => current.includes("priorities") ? current : [...current, "priorities"]);
    window.localStorage.setItem("study-system:dashboard-layout-v3", "true");
  }, []);

  useEffect(() => {
    window.localStorage.setItem("study-system:dashboard-visible", JSON.stringify(dashboardVisible));
  }, [dashboardVisible]);

  useEffect(() => {
    window.localStorage.setItem("study-system:dashboard-order", JSON.stringify(dashboardOrder));
  }, [dashboardOrder]);

  useEffect(() => {
    window.localStorage.setItem("study-system:dashboard-metric-order", JSON.stringify(dashboardMetricOrder));
  }, [dashboardMetricOrder]);

  useEffect(() => {
    window.localStorage.setItem("study-system:dashboard-compact", String(dashboardCompact));
  }, [dashboardCompact]);

  useEffect(() => {
    window.localStorage.setItem("study-system:page", page);
  }, [page]);

  useEffect(() => {
    // Normaliza a primeira entrada sem criar um passo extra no histórico.
    if (!pageFromLocation()) {
      window.history.replaceState({ page }, "", `${window.location.pathname}${window.location.search}${pageHash(page)}`);
    }

    // O navegador pode notificar a navegação por popstate e/ou hashchange,
    // dependendo de como a entrada do histórico foi criada.
    const syncPageWithUrl = () => {
      const routePage = pageFromLocation();
      if (!routePage) return;
      setPage(current => current === routePage ? current : routePage);
      setMobileOpen(false);
      if (routePage !== "Simulados") setExamMode("setup");
    };

    window.addEventListener("popstate", syncPageWithUrl);
    window.addEventListener("hashchange", syncPageWithUrl);
    return () => {
      window.removeEventListener("popstate", syncPageWithUrl);
      window.removeEventListener("hashchange", syncPageWithUrl);
    };
  }, []);

  useEffect(() => {
    const clock = window.setInterval(() => setCurrentTime(new Date()), 60_000);
    return () => window.clearInterval(clock);
  }, []);


  useEffect(() => {
    const client = supabase;
    if (!client) { setDashboardError("Supabase não está configurado."); setDashboardLoading(false); return; }
    let active = true;
    const loadDashboard = async () => {
      setDashboardLoading(true);
      setDashboardError("");
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1).toISOString();
      const heatmapStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay() - 52 * 7);
      const yearAgo = heatmapStart.toISOString();
      const [subjectsResult, questionsResult, topicsResult, dueResult, answersResult, sessionsResult, reviewsResult] = await Promise.all([
        client.from("subjects").select("id,name,color").order("position"),
        client.from("questions").select("id,subject_id,created_at").is("deleted_at", null),
        client.from("topics").select("id,subject_id,name,position").order("position"),
        client.from("card_states").select("question_id,due").lte("due", now.toISOString()),
        client.from("answers").select("question_id,correct,answered_at").gte("answered_at", yearAgo),
        client.from("study_sessions").select("active_ms,started_at").gte("started_at", todayStart),
        client.from("review_logs").select("review").gte("review", sixMonthsAgo),
      ]);
      const failure = subjectsResult.error || questionsResult.error || topicsResult.error || dueResult.error || answersResult.error || sessionsResult.error || reviewsResult.error;
      if (failure) {
        if (active) { setDashboardError(failure.message); setDashboardLoading(false); }
        return;
      }
      const subjectRows = subjectsResult.data ?? [];
      const questionRows = questionsResult.data ?? [];
      const topicRows = topicsResult.data ?? [];
      setWorkspaceTopics(topicRows as WorkspaceTopic[]);
      const dueRows = dueResult.data ?? [];
      const answerRows = answersResult.data ?? [];
      const sessionRows = sessionsResult.data ?? [];
      const reviewRows = reviewsResult.data ?? [];
      const activeQuestionIds = new Set(questionRows.map(row => row.id));
      const dueQuestionIds = new Set(dueRows.filter(row => activeQuestionIds.has(row.question_id)).map(row => row.question_id));
      const recentAnswers = answerRows.filter(row => row.answered_at >= thirtyDaysAgo);
      const correctAnswers = recentAnswers.filter(row => row.correct).length;
      const studyMs = sessionRows.reduce((total, row) => total + Number(row.active_ms || 0), 0);
      const dateKey = (date: Date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
      const activityCounts = new Map<string, number>();
      answerRows.forEach(row => {
        const key = dateKey(new Date(row.answered_at));
        activityCounts.set(key, (activityCounts.get(key) ?? 0) + 1);
      });
      const activeDays = Array.from({ length: 371 }, (_, index) => {
        const date = new Date(heatmapStart.getFullYear(), heatmapStart.getMonth(), heatmapStart.getDate() + index);
        const key = dateKey(date);
        return { date: key, count: activityCounts.get(key) ?? 0 };
      });
      const activeDateSet = new Set(activeDays.filter(day => day.count > 0).map(day => day.date));
      let currentStreak = 0;
      for (let offset = activeDateSet.has(dateKey(now)) ? 0 : 1; offset < 364; offset++) {
        const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
        if (!activeDateSet.has(dateKey(date))) break;
        currentStreak++;
      }
      let longestStreak = 0;
      let runningStreak = 0;
      activeDays.forEach(day => {
        runningStreak = day.count > 0 ? runningStreak + 1 : 0;
        longestStreak = Math.max(longestStreak, runningStreak);
      });
      const chart = Array.from({ length: 6 }, (_, index) => {
        const monthDate = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
        const year = monthDate.getFullYear();
        const month = monthDate.getMonth();
        const monthReviews = reviewRows.filter(row => { const date = new Date(row.review); return date.getFullYear() === year && date.getMonth() === month; }).length;
        const monthNew = questionRows.filter(row => { const date = new Date(row.created_at); return date.getFullYear() === year && date.getMonth() === month; }).length;
        const monthAnswers = answerRows.filter(row => { const date = new Date(row.answered_at); return date.getFullYear() === year && date.getMonth() === month; });
        return { month: monthDate.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""), revisoes: monthReviews, novas: monthNew, respostas: monthAnswers.length };
      });
      const colors = ["#71717a", "#a1a1aa", "#52525b", "#d4d4d8", "#3f3f46"];
      const questionSubjectById = new Map(questionRows.map(question => [question.id, question.subject_id]));
      const subjectsData = subjectRows.map((subject, index) => {
        const subjectQuestions = questionRows.filter(question => question.subject_id === subject.id);
        const subjectQuestionIds = new Set(subjectQuestions.map(question => question.id));
        return {
          id: subject.id,
          name: subject.name,
          color: subject.color || colors[index % colors.length],
          count: subjectQuestions.length,
          due: [...dueQuestionIds].filter(id => subjectQuestionIds.has(id)).length,
          topics: topicRows.filter(topic => topic.subject_id === subject.id).length,
          answered: answerRows.filter(answer => questionSubjectById.get(answer.question_id) === subject.id).length,
          correct: answerRows.filter(answer => questionSubjectById.get(answer.question_id) === subject.id && answer.correct).length,
          accuracy: answerRows.some(answer => questionSubjectById.get(answer.question_id) === subject.id) ? Math.round(answerRows.filter(answer => questionSubjectById.get(answer.question_id) === subject.id && answer.correct).length / answerRows.filter(answer => questionSubjectById.get(answer.question_id) === subject.id).length * 100) : null,
        };
      });
      if (active) {
        setSelectedSubjects(current => current.length ? current.filter(name => subjectRows.some(subject => subject.name === name)) : subjectRows.map(subject => subject.name));
        setDashboardData({
          pendingReviews: dueQuestionIds.size,
          accuracy: recentAnswers.length ? Math.round(correctAnswers / recentAnswers.length * 100) : null,
          studyMinutes: Math.round(studyMs / 60000),
          todayAnswered: answerRows.filter(row => row.answered_at >= todayStart).length,
          activeDays,
          currentStreak,
          longestStreak,
          totalActiveDays: activeDays.filter(day => day.count > 0).length,
          subjects: subjectsData,
          chart,
        });
        setDashboardLoading(false);
      }
    };
    void loadDashboard().catch(error => {
      if (active) {
        setDashboardError(error instanceof Error ? error.message : "Falha ao consultar o banco.");
        setDashboardLoading(false);
      }
    });
    return () => { active = false; };
  }, [dashboardRefresh]);

  useEffect(() => {
    const container = activityScrollRef.current;
    const todayCell = todayActivityRef.current;
    if (!container || !todayCell || dashboardLoading) return;
    const cellRight = todayCell.getBoundingClientRect().right;
    const containerRight = container.getBoundingClientRect().right;
    container.scrollLeft = Math.max(0, container.scrollLeft + cellRight - containerRight + 12);
  }, [dashboardLoading, dashboardData?.activeDays.length, currentTime.getDate()]);

  const refreshWorkspaceQuestions = async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from("questions")
      .select("id,type,statement,back,options,correct_option,explanation,notes,subject_id,topic_id,tags,difficulty,source,favorite,dedupe_key,created_at,subjects(name),topics(name)")
      .is("deleted_at", null).order("created_at", { ascending: false }).limit(5000);
    if (error) throw new Error(error.message);
    setWorkspaceQuestions((data ?? []) as unknown as WorkspaceQuestion[]);
  };
  const refreshWorkspaceTopics = async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from("topics").select("id,subject_id,name,position").order("position");
    if (error) throw new Error(error.message);
    setWorkspaceTopics((data ?? []) as WorkspaceTopic[]);
  };
  const refreshExamHistory = async () => {
    if (!supabase) { setExamHistoryLoading(false); return; }
    const { data: exams, error } = await supabase.from("exams")
      .select("id,title,started_at,elapsed_s,time_limit_s").eq("status", "finished")
      .order("started_at", { ascending: false }).limit(10);
    if (error) throw new Error(error.message);
    if (!exams?.length) { setExamHistory([]); setExamHistoryLoading(false); return; }
    const { data: items, error: itemsError } = await supabase.from("exam_items")
      .select("exam_id,question_id,selected,correct,position,questions(statement,subjects(name),topics(name))")
      .in("exam_id", exams.map(exam => exam.id)).order("position");
    if (itemsError) throw new Error(itemsError.message);
    setExamHistory(exams.map(exam => ({
      ...exam, items: (items ?? []).filter(item => item.exam_id === exam.id) as unknown as ExamHistory["items"],
    })));
    setExamHistoryLoading(false);
  };
  const refreshImportHistory = async () => {
    if (!supabase) { setImportHistoryLoading(false); return; }
    const { data, error } = await supabase.from("imports").select("id,filename,format,total,imported,errors,status,created_at").order("created_at", { ascending: false }).limit(20);
    if (error) throw new Error(error.message);
    setImportHistory((data ?? []) as ImportHistoryRow[]); setImportHistoryLoading(false);
  };
  const undoImport = async (item: ImportHistoryRow) => {
    if (!supabase || item.status === "undone" || !window.confirm("Desfazer esta importação? As questões serão movidas para a lixeira e o histórico de respostas será preservado.")) return;
    const { data, error } = await supabase.rpc("undo_import", { p_id: item.id });
    if (error) return notify("Não foi possível desfazer a importação: " + error.message);
    await refreshImportHistory(); await refreshWorkspaceQuestions(); await refreshTrash();
    setDashboardRefresh(value => value + 1); notify(String(data ?? 0) + " questões movidas para a lixeira.");
  };
  const refreshTrash = async () => {
    if (!supabase) { setTrashLoading(false); return; }
    const { data, error } = await supabase.from("questions").select("id,type,statement,deleted_at,subjects(name)")
      .not("deleted_at", "is", null).order("deleted_at", { ascending: false }).limit(500);
    if (error) throw new Error(error.message);
    setTrashQuestions((data ?? []) as unknown as TrashQuestion[]); setTrashLoading(false);
  };
  const restoreTrashQuestion = async (question: TrashQuestion) => {
    if (!supabase) return;
    const { error } = await supabase.from("questions").update({ deleted_at: null }).eq("id", question.id);
    if (error) notify("Não foi possível restaurar a questão: " + error.message);
    else { await refreshTrash(); await refreshWorkspaceQuestions(); setDashboardRefresh(value => value + 1); notify("Questão restaurada ao acervo."); }
  };
  const refreshWorkspaceErrors = async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from("answers")
      .select("question_id,answered_at,questions!inner(statement,subject_id,topic_id,subjects(name),topics(name))")
      .eq("correct", false).order("answered_at", { ascending: false }).limit(100);
    if (error) throw new Error(error.message);
    setWorkspaceErrors((data ?? []) as unknown as WorkspaceError[]);
  };
  const saveSubject = async () => {
    if (!supabase || !subjectEditor) return;
    const name = subjectEditor.name.trim();
    if (!name) return notify("Informe o nome da matéria.");
    setSubjectSaving(true);
    try {
      const result = subjectEditor.id
        ? await supabase.from("subjects").update({ name, color: subjectEditor.color }).eq("id", subjectEditor.id)
        : await supabase.from("subjects").insert({ name, color: subjectEditor.color, position: dashboardSubjects.length });
      if (result.error) throw new Error(result.error.message);
      setSubjectEditor(null); setSelectedSubjectName(name); setDashboardRefresh(value => value + 1);
      notify(subjectEditor.id ? "Matéria atualizada." : "Matéria criada.");
    } catch (error) { notify(error instanceof Error ? error.message : "Não foi possível salvar a matéria."); }
    finally { setSubjectSaving(false); }
  };
  const exportSubjectCSV = (subject: DashboardSubject) => {
    const rows = workspaceQuestions.filter(question => question.subject_id === subject.id);
    const columns = ["tipo","materia","assunto","enunciado","resposta","alternativas","gabarito","explicacao","etiquetas","dificuldade","origem"];
    const cell = (value: unknown) => '"' + String(value ?? "").replace(/"/g, '""') + '"';
    const csv = [columns.map(cell).join(","), ...rows.map(question => [
      question.type, subject.name, question.topics?.name ?? "", question.statement, question.back,
      (question.options ?? []).map(option => option.text).join(" | "), question.correct_option ?? "",
      question.explanation, (question.tags ?? []).join(" | "), question.difficulty, question.source,
    ].map(cell).join(","))].join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob); const link = document.createElement("a");
    link.href = url; link.download = "study-system-" + subject.name.toLowerCase().replace(/[^a-z0-9]+/g,"-") + ".csv";
    document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(rows.length + " questões exportadas em CSV.");
  };
  const duplicateSubject = async (subject: DashboardSubject) => {
    if (!supabase || !window.confirm("Duplicar a matéria, seus assuntos e suas questões? O histórico de revisão não será copiado.")) return;
    try {
      const created = await supabase.from("subjects").insert({ name: subject.name + " (cópia)", color: subject.color, position: dashboardSubjects.length }).select("id").single();
      if (created.error || !created.data) throw new Error(created.error?.message ?? "Não foi possível duplicar a matéria.");
      const sourceTopics = workspaceTopics.filter(topic => topic.subject_id === subject.id);
      const topicMap = new Map<string,string>();
      if (sourceTopics.length) {
        const topicResult = await supabase.from("topics").insert(sourceTopics.map(topic => ({ subject_id: created.data.id, name: topic.name, position: topic.position }))).select("id,name");
        if (topicResult.error) { await supabase.from("subjects").delete().eq("id", created.data.id); throw new Error(topicResult.error.message); }
        for (const oldTopic of sourceTopics) { const copy = topicResult.data?.find(topic => topic.name === oldTopic.name); if (copy) topicMap.set(oldTopic.id, copy.id); }
      }
      const sourceResult = await supabase.from("questions")
        .select("id,type,statement,back,options,correct_option,explanation,notes,subject_id,topic_id,tags,difficulty,source,favorite,dedupe_key")
        .eq("subject_id", subject.id).is("deleted_at", null).limit(10000);
      if (sourceResult.error) { await supabase.from("subjects").delete().eq("id", created.data.id); throw new Error(sourceResult.error.message); }
      const sourceQuestions = sourceResult.data ?? [];
      if (sourceQuestions.length) {
        const rows = sourceQuestions.map(question => ({
          type: question.type, statement: question.statement, back: question.back, options: question.options,
          correct_option: question.correct_option, explanation: question.explanation, notes: question.notes,
          subject_id: created.data.id, topic_id: question.topic_id ? topicMap.get(question.topic_id) ?? null : null,
          tags: question.tags, difficulty: question.difficulty, source: "Duplicado de " + subject.name,
          favorite: false, dedupe_key: question.dedupe_key + "::copy::" + crypto.randomUUID(),
        }));
        for (let index = 0; index < rows.length; index += 100) {
          const copied = await supabase.from("questions").insert(rows.slice(index, index + 100));
          if (copied.error) { await supabase.from("subjects").delete().eq("id", created.data.id); throw new Error(copied.error.message); }
        }
      }
      await refreshWorkspaceQuestions(); await refreshWorkspaceTopics(); setDashboardRefresh(value => value + 1);
      setSelectedSubjectName(subject.name + " (cópia)"); notify("Matéria duplicada com " + sourceQuestions.length + " questões.");
    } catch (error) { notify(error instanceof Error ? error.message : "Não foi possível duplicar a matéria."); }
  };
  const saveTopic = async () => {
    if (!supabase || !topicEditor) return;
    const name = topicEditor.name.trim();
    if (!name) return notify("Informe o nome do assunto.");
    setTopicSaving(true);
    try {
      const result = await supabase.from("topics").insert({ subject_id: topicEditor.subject_id, name, position: workspaceTopics.filter(topic => topic.subject_id === topicEditor.subject_id).length });
      if (result.error) throw new Error(result.error.message);
      await refreshWorkspaceTopics(); setDashboardRefresh(value => value + 1); setTopicEditor(null);
      notify("Assunto criado.");
    } catch (error) { notify(error instanceof Error ? error.message : "Não foi possível criar o assunto."); }
    finally { setTopicSaving(false); }
  };
  const removeTopic = async (topic: WorkspaceTopic) => {
    if (!supabase || !window.confirm("Excluir este assunto? Assuntos vinculados a questões não podem ser removidos.")) return;
    const { error } = await supabase.from("topics").delete().eq("id", topic.id);
    if (error) notify("Não foi possível excluir: " + error.message);
    else { await refreshWorkspaceTopics(); setDashboardRefresh(value => value + 1); notify("Assunto removido."); }
  };
  const saveWorkspaceQuestion = async () => {
    if (!supabase || !questionEditor) return;
    const draft = questionEditor;
    if (!draft.statement.trim()) return notify("Informe o enunciado da questão.");
    if (!draft.subject_id) return notify("Selecione uma matéria.");
    const options = draft.type === "mcq"
      ? draft.options.map((text, index) => ({ id: "abcdefghij"[index], text: text.trim() })).filter(option => option.text)
      : [];
    if (draft.type === "mcq" && (options.length < 2 || !options.some(option => option.id === "abcdefghij"[draft.correctIndex])))
      return notify("Preencha ao menos duas alternativas e marque a correta.");
    if (draft.type === "flashcard" && !draft.back.trim() && !/\\{\\{c\\d+::/.test(draft.statement))
      return notify("Preencha a resposta do flashcard.");
    setQuestionSaving(true);
    try {
      const tags = [...new Set(draft.tags.split(",").map(tag => tag.trim()).filter(Boolean))];
      const row = {
        type: draft.type, statement: draft.statement.trim(), back: draft.type === "flashcard" ? draft.back.trim() : "",
        options, correct_option: draft.type === "mcq" ? "abcdefghij"[draft.correctIndex] : null,
        explanation: draft.explanation.trim(), notes: "", subject_id: draft.subject_id, topic_id: draft.topic_id || null,
        tags, difficulty: draft.difficulty, source: draft.source.trim(), dedupe_key: dedupeKey(draft.statement),
      };
      const result = draft.id
        ? await supabase.from("questions").update(row).eq("id", draft.id)
        : await supabase.from("questions").insert(row);
      if (result.error) throw new Error(result.error.message);
      if (tags.length) {
        const tagResult = await supabase.from("tags").upsert(tags.map(name => ({ name })), { onConflict: "user_id,name", ignoreDuplicates: true });
        if (tagResult.error) throw new Error(tagResult.error.message);
      }
      await refreshWorkspaceQuestions();
      setDashboardRefresh(value => value + 1);
      setQuestionEditor(null);
      notify(draft.id ? "Questão atualizada." : "Questão criada.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Não foi possível salvar a questão.");
    } finally { setQuestionSaving(false); }
  };
  const openQuestionEditor = (question?: WorkspaceQuestion) => {
    if (!question) {
      setQuestionEditor({ ...emptyQuestionDraft(), subject_id: dashboardSubjects[0]?.id ?? "" });
      return;
    }
    const options = (question.options ?? []).map(option => option.text);
    const correctIndex = Math.max(0, (question.options ?? []).findIndex(option => option.id === question.correct_option));
    setQuestionEditor({
      id: question.id, type: question.type, statement: question.statement, back: question.back ?? "",
      options: question.type === "mcq" ? [...options, "", "", "", ""].slice(0, Math.max(4, options.length)) : ["", "", "", ""],
      correctIndex, explanation: question.explanation ?? "", subject_id: question.subject_id, topic_id: question.topic_id ?? "",
      tags: (question.tags ?? []).join(", "), difficulty: question.difficulty ?? 2, source: question.source ?? "",
    });
  };
  const removeWorkspaceQuestion = async (question: WorkspaceQuestion) => {
    if (!supabase || !window.confirm("Mover esta questão para a lixeira? O histórico de respostas será preservado.")) return;
    const { error } = await supabase.from("questions").update({ deleted_at: new Date().toISOString() }).eq("id", question.id);
    if (error) notify(error.message);
    else { setWorkspaceQuestions(current => current.filter(item => item.id !== question.id)); setSelectedQuestionIds(current => { const next = new Set(current); next.delete(question.id); return next; }); void refreshTrash(); setDashboardRefresh(value => value + 1); notify("Questão movida para a lixeira."); }
  };
  const deleteSelectedQuestions = async (questions: WorkspaceQuestion[]) => {
    if (!supabase || bulkQuestionsBusy || !questions.length) return;
    const ids = questions.map(question => question.id);
    if (!window.confirm(`Mover ${ids.length} questão(ões) selecionada(s) para a lixeira? O histórico de respostas será preservado.`)) return;
    setBulkQuestionsBusy(true);
    try {
      const { error } = await supabase.from("questions")
        .update({ deleted_at: new Date().toISOString() }).in("id", ids);
      if (error) throw new Error(error.message);
      setSelectedQuestionIds(current => {
        const next = new Set(current);
        ids.forEach(id => next.delete(id));
        return next;
      });
      await refreshWorkspaceQuestions();
      await refreshTrash();
      setDashboardRefresh(value => value + 1);
      notify(`${ids.length} questão(ões) movida(s) para a lixeira.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Não foi possível excluir as questões selecionadas.");
    } finally { setBulkQuestionsBusy(false); }
  };
  const applyBulkQuestionOrganization = async (questions: WorkspaceQuestion[]) => {
    if (!supabase || bulkQuestionsBusy || !questions.length) return;
    if (!bulkSubjectTarget) return notify("Selecione a matéria de destino.");
    const targetTopic = bulkTopicTarget || null;
    if (targetTopic && !workspaceTopics.some(topic => topic.id === targetTopic && topic.subject_id === bulkSubjectTarget))
      return notify("O assunto selecionado não pertence à matéria de destino.");
    const ids = questions.map(question => question.id);
    if (!window.confirm(`Alterar a matéria e o assunto de ${ids.length} questão(ões) selecionada(s)?`)) return;
    setBulkQuestionsBusy(true);
    try {
      const { error } = await supabase.from("questions")
        .update({ subject_id: bulkSubjectTarget, topic_id: targetTopic }).in("id", ids);
      if (error) throw new Error(error.message);
      setSelectedQuestionIds(new Set());
      setBulkSubjectTarget("");
      setBulkTopicTarget("");
      await refreshWorkspaceQuestions();
      setDashboardRefresh(value => value + 1);
      notify(`Organização atualizada em ${ids.length} questão(ões).`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Não foi possível atualizar as questões selecionadas.");
    } finally { setBulkQuestionsBusy(false); }
  };
  const toggleQuestionSelection = (questionId: string) => {
    setSelectedQuestionIds(current => {
      const next = new Set(current);
      if (next.has(questionId)) next.delete(questionId);
      else next.add(questionId);
      return next;
    });
  };
  const toggleVisibleQuestionSelection = (questionIds: string[]) => {
    setSelectedQuestionIds(current => {
      const next = new Set(current);
      const allSelected = questionIds.length > 0 && questionIds.every(id => next.has(id));
      questionIds.forEach(id => allSelected ? next.delete(id) : next.add(id));
      return next;
    });
  };
  const rebuildImportRows = (records: Raw[], mapping: Mapping, known: Set<string>, sourceLines: number[] = records.map((_, index) => index + 1)) => {
    const seen = new Set<string>();
    setImportRows(records.map((record, index) => {
      const item = convert(record, mapping);
      const key = dedupeKey(item.statement);
      const duplicate = Boolean(key && (known.has(key) || seen.has(key)));
      seen.add(key);
      return { ...item, duplicate, skip: false, sourceLine: sourceLines[index] ?? index + 1 };
    }));
  };
  const chooseImportFile = async (file: File) => {
    if (!supabase) return notify("O banco de dados não está configurado.");
    try {
      if (file.size > MAX_FILE_BYTES) throw new Error("Arquivo maior que 5 MB.");
      const parsed = parseFile(file.name, await file.text());
      const { data, error } = await supabase.from("questions").select("statement").is("deleted_at", null).limit(10000);
      if (error) throw new Error(error.message);
      const known = new Set((data ?? []).map(row => dedupeKey(row.statement)));
      const mapping = guessMapping(parsed.records);
        setImportSourceLines(parsed.records.map((_, index) => index + 1));
      setImportData({ name: file.name, ...parsed });
      setImportExisting(known);
      setImportMapping(mapping);
      rebuildImportRows(parsed.records, mapping, known);
      setImportFileName(file.name);
      setImportSubject(dashboardSubjects[0]?.id ?? "");
      setImportTopic("");
      setImportPreview({ count: parsed.records.length, error: "" });
    } catch (error) {
      setImportData(null); setImportRows([]); setImportSourceLines([]);
      setImportPreview({ count: 0, error: error instanceof Error ? error.message : "Falha ao interpretar o arquivo." });
    }
  };
  const cancelImport = () => {
    if (importBusy) return;
    setImportData(null);
    setImportFileName("");
    setImportPreview(null);
    setImportRows([]);
    setImportExisting(new Set());
    setImportMapping({});
    setImportSubject("");
    setImportTopic("");
    setImportSourceLines([]);
    notify("Importação cancelada. Nenhuma questão desta prévia foi salva.");
  };
  const selectedImportCount = importRows.filter(row => !row.skip).length;
  const deleteSelectedImportRows = () => {
    if (importBusy || selectedImportCount === 0) return;
    const count = selectedImportCount;
    if (!window.confirm(`Excluir ${count} registro(s) selecionado(s) desta prévia? Eles serão removidos apenas da lista e não serão importados.`)) return;
    setImportRows(current => current.filter(row => row.skip));
    setImportPreview(current => current ? { ...current, count: Math.max(0, current.count - count) } : current);
    setImportData(current => current ? { ...current, records: current.records.filter((_, index) => importRows[index]?.skip) } : current);
    setImportSourceLines(current => current.filter((_, index) => importRows[index]?.skip));
    notify(`${count} registro(s) removido(s) da prévia.`);
  };
  const toggleAllImportRows = () => {
    const allSelected = importRows.length > 0 && importRows.every(row => !row.skip);
    setImportRows(current => current.map(row => ({ ...row, skip: allSelected })));
  };
  const runImport = async () => {
    if (!supabase || !importData) return;
    if (!importSubject) return notify("Selecione a matéria de destino.");
    const ready = importRows.filter(row => !row.skip && !row.errors.length);
    if (!ready.length) return notify("Não há questões válidas selecionadas para importar.");
    setImportBusy(true);
    try {
      const topicNames = [...new Set(ready.map(row => row.topic.trim()).filter(Boolean))];
      const topicIds = new Map<string, string>();
      if (topicNames.length) {
        const { data: existingTopics, error: topicsError } = await supabase.from("topics").select("id,name").eq("subject_id", importSubject);
        if (topicsError) throw new Error(topicsError.message);
        for (const name of topicNames) {
          const key = name.toLocaleLowerCase("pt-BR");
          let found = (existingTopics ?? []).find(topic => topic.name.trim().toLocaleLowerCase("pt-BR") === key);
          if (!found) {
            const created = await supabase.from("topics").insert({ subject_id: importSubject, name }).select("id,name").single();
            if (created.error || !created.data) throw new Error(created.error?.message ?? "Não foi possível criar o assunto.");
            found = created.data;
          }
          topicIds.set(key, found.id);
        }
      }
      const items = ready.map(({ errors, skip, duplicate, sourceLine, ...item }) => ({
        ...item, subject_id: importSubject,
        topic_id: item.topic.trim() ? topicIds.get(item.topic.trim().toLocaleLowerCase("pt-BR")) ?? null : importTopic || null,
        source: importData.name, dedupe_key: dedupeKey(item.statement),
      }));
      const report = importRows.flatMap(row => row.skip || row.errors.length
        ? [{ line: row.sourceLine, errors: row.errors.length ? row.errors : [row.duplicate ? "Duplicata ignorada" : "Desmarcada"] }]
        : []);
      const { error } = await supabase.rpc("import_questions", {
        p_filename: importData.name, p_format: importData.format, p_items: items, p_errors: report,
      });
      if (error) throw new Error(error.message);
      await refreshWorkspaceQuestions();
      await refreshWorkspaceTopics();
      await refreshImportHistory();
      setDashboardRefresh(value => value + 1);
      notify(`${items.length} questões importadas com sucesso.`);
      setImportData(null); setImportRows([]); setImportExisting(new Set()); setImportPreview(null); setImportFileName(""); setImportSourceLines([]);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Falha ao importar as questões.");
    } finally { setImportBusy(false); }
  };

  const exportBackup = async () => {
    if (!supabase || backupBusy) return;
    setBackupBusy(true);
    try {
      const backup = await createBackup();
      const date = new Date().toISOString().slice(0, 10);
      download(`study-system-backup-${date}.json`, JSON.stringify(backup, null, 2), "application/json;charset=utf-8");
      notify("Backup completo exportado, incluindo os arquivos de mídia.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Não foi possível exportar o backup.");
    } finally {
      setBackupBusy(false);
    }
  };
  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  };
  const restoreBackupFromFile = async (file: File) => {
    if (!supabase || backupBusy) return;
    if (file.size > MAX_BACKUP_FILE_BYTES) {
      notify("O arquivo excede o limite de 150 MB.");
      return;
    }
    setBackupBusy(true);
    try {
      const backup = await readBackup(await file.text());
      const totalRecords = Object.values(backup.data.tables).reduce((sum, rows) => sum + rows.length, 0);
      const modeDescription = restoreMode === "replace"
        ? "SUBSTITUIR os dados atuais da conta pelos dados do arquivo"
        : "MESCLAR os dados do arquivo com os dados atuais (conflitos existentes serão preservados)";
      const confirmed = window.confirm(
        `Backup validado. Foram encontrados ${totalRecords} registros e ${backup.media.length} arquivos de mídia.\n\nModo escolhido: ${modeDescription}.\n\nAntes da restauração, será baixado um backup de segurança da conta atual. Deseja continuar?`
      );
      if (!confirmed) return;

      // A restauração só começa se o backup de segurança da conta atual for concluído.
      const safetyBackup = await createBackup();
      const date = new Date().toISOString().slice(0, 10);
      download(`study-system-backup-seguranca-${date}.json`, JSON.stringify(safetyBackup, null, 2), "application/json;charset=utf-8");
      const restoreResult = await restoreBackup(backup, restoreMode);
      notify(restoreResult.cleanupWarning ?? "Backup restaurado. A página será atualizada.");
      window.setTimeout(() => window.location.reload(), restoreResult.cleanupWarning ? 4000 : 900);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Não foi possível restaurar o backup.");
    } finally {
      setBackupBusy(false);
    }
  };
  const navigate = (next: Page) => {
    if (next !== page) {
      window.history.pushState({ page: next }, "", `${window.location.pathname}${window.location.search}${pageHash(next)}`);
      setPage(next);
    }
    setMobileOpen(false);
    if (next !== "Simulados") setExamMode("setup");
  };
  const moveDashboardItem = (sourceId: string, targetId: string) => {
    if (!sourceId || sourceId === targetId) return;
    setDashboardDraftOrder(current => {
      const next = [...current];
      const sourceIndex = next.indexOf(sourceId);
      const targetIndex = next.indexOf(targetId);
      if (sourceIndex < 0 || targetIndex < 0) return current;
      [next[sourceIndex], next[targetIndex]] = [next[targetIndex], next[sourceIndex]];
      return next;
    });
    setSelectedDashboardId(sourceId);
  };
  const moveDashboardWithKeyboard = (id: string, direction: "left" | "right" | "up" | "down") => {
    const visibleOrder = dashboardDraftOrder.filter(item => dashboardDraftVisible.includes(item));
    const index = visibleOrder.indexOf(id);
    if (index < 0) return;
    const offset = direction === "left" ? -1 : direction === "right" ? 1 : direction === "up" ? -2 : 2;
    const targetIndex = Math.max(0, Math.min(visibleOrder.length - 1, index + offset));
    if (targetIndex !== index) moveDashboardItem(id, visibleOrder[targetIndex]);
  };
  const moveDashboardMetric = (sourceId: string, targetId: string) => {
    if (!sourceId || sourceId === targetId) return;
    setDashboardDraftMetricOrder(current => {
      const next = [...current];
      const sourceIndex = next.indexOf(sourceId);
      const targetIndex = next.indexOf(targetId);
      if (sourceIndex < 0 || targetIndex < 0) return current;
      [next[sourceIndex], next[targetIndex]] = [next[targetIndex], next[sourceIndex]];
      return next;
    });
  };
  const moveDashboardMetricWithKeyboard = (id: string, direction: "left" | "right") => {
    const index = dashboardDraftMetricOrder.indexOf(id);
    const targetIndex = Math.max(0, Math.min(dashboardDraftMetricOrder.length - 1, index + (direction === "left" ? -1 : 1)));
    if (index >= 0 && targetIndex !== index) moveDashboardMetric(id, dashboardDraftMetricOrder[targetIndex]);
  };
  const finishExam = async () => {
    if (!examQuestions.length) { notify("Não há questões disponíveis para concluir este simulado."); setExamMode("setup"); return; }
    if (!supabase || examSaving || examSavedId) return;
    setExamSaving(true);
    try {
      const elapsed = Math.max(0, Number(examDuration) * 60 - secondsLeft);
      const created = await supabase.from("exams").insert({
        title: examName.trim() || `Simulado · ${new Date().toLocaleDateString("pt-BR")}`,
        config: { subject: examSubject, topic_id: examTopic === "all" ? null : examTopic, count: examQuestions.length, marked: examMarked.map(index => examQuestions[index]?.id).filter(Boolean) },
        time_limit_s: Number(examDuration) * 60, elapsed_s: elapsed, status: "paused",
      }).select("id").single();
      if (created.error) throw new Error(created.error.message);
      const items = await supabase.from("exam_items").insert(examQuestions.map((question, index) => ({
        exam_id: created.data.id, question_id: question.id, position: index,
        selected: examAnswers[index] === undefined ? null : question.optionIds[examAnswers[index]] ?? null,
      })));
      if (items.error) {
        await supabase.from("exams").delete().eq("id", created.data.id);
        throw new Error(items.error.message);
      }
      const completed = await supabase.rpc("finish_exam", { p_exam: created.data.id, p_elapsed: elapsed });
      if (completed.error) {
        await supabase.from("exams").delete().eq("id", created.data.id);
        throw new Error(completed.error.message);
      }
      setExamSavedId(created.data.id);
      setExamMode("result");
      setDashboardRefresh(value => value + 1);
      void refreshWorkspaceErrors().catch(error => notify(error instanceof Error ? error.message : "Falha ao atualizar o caderno de erros."));
      void refreshExamHistory().catch(error => { setExamHistoryLoading(false); notify(error instanceof Error ? error.message : "Falha ao atualizar o histórico."); });
      notify("Simulado salvo no histórico da sua conta.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Não foi possível salvar o simulado.");
    } finally { setExamSaving(false); }
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setSearchOpen(true); }
      if (event.key === "Escape") { setSearchOpen(false); setEventOpen(false); setMobileOpen(false); if (session) void closeStudySession(); }
      if (session) {
        const current = sessionQuestions[sessionIndex];
        if (!current) return;
        const target = event.target as HTMLElement;
        const isEditing = target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
        if (!isEditing) {
          if (event.code === "Space" && current.kind === "Flashcard") { event.preventDefault(); setRevealed(value => !value); }
          if (event.key === "Enter" && current.kind === "Múltipla escolha" && selectedAnswer !== null && !confirmed) setConfirmed(true);
          if (/^[1-4]$/.test(event.key) && current.kind === "Múltipla escolha" && !confirmed) setSelectedAnswer(Number(event.key) - 1);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [session, sessionIndex, sessionQuestions, selectedAnswer, confirmed]);
  useEffect(() => {
    if (!session || sessionRating === null) return;
    const timer = window.setTimeout(() => {
      if (sessionIndex + 1 >= sessionQuestions.length) {
        if (supabase && activeSessionId) void supabase.from("study_sessions").update({
          status: "finished", ended_at: new Date().toISOString(), position: sessionQuestions.length,
          active_ms: Math.max(0, Date.now() - sessionStartedAt.current),
        }).eq("id", activeSessionId);
        setSession(false); setSessionIndex(0); setActiveSessionId(null); setDashboardRefresh(value => value + 1); notify("Sessão concluída. Respostas e agendamentos salvos.");
      } else {
        setSessionIndex(index => index + 1); sessionQuestionStartedAt.current = Date.now();
        setRevealed(false); setSelectedAnswer(null); setConfirmed(false); setSessionRating(null);
      }
    }, 260);
    return () => window.clearTimeout(timer);
  }, [sessionRating, session, sessionIndex, sessionQuestions.length, activeSessionId]);
  useEffect(() => {
    if (examMode !== "running") return;
    const timer = window.setInterval(() => setSecondsLeft(value => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [examMode]);
  useEffect(() => { if (secondsLeft === 0 && examMode === "running") finishExam(); }, [secondsLeft, examMode]);

  const activeQuestion = sessionQuestions[sessionIndex] ?? { subject: "", topic: "", kind: "Flashcard" as const, prompt: "", options: [], answer: 0, explanation: "", front: "", back: "" };
  const examPool = useMemo(() => workspaceQuestions.filter(question =>
    question.type === "mcq" && !!question.correct_option && (question.options?.length ?? 0) >= 2 &&
    (examSubject === "Todas as matérias" || question.subjects?.name === examSubject) &&
    (examTopic === "all" || question.topic_id === examTopic)
  ), [workspaceQuestions, examSubject, examTopic]);
  const examAvailableCount = examPool.length;
  const requestedExamCount = Math.max(0, Math.floor(Number(examCount) || 0));
  const examQuestions = useMemo<ExamQuestion[]>(() => {
    const shuffled = [...examPool];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const target = Math.floor(Math.random() * (index + 1));
      [shuffled[index], shuffled[target]] = [shuffled[target], shuffled[index]];
    }
    return shuffled.slice(0, Math.min(requestedExamCount, shuffled.length)).map(question => ({
      id: question.id, optionIds: (question.options ?? []).map(option => option.id),
      subject: question.subjects?.name ?? "Sem matéria", topic: question.topics?.name ?? "Sem assunto",
      kind: "Múltipla escolha", prompt: question.statement, options: (question.options ?? []).map(option => option.text),
      answer: Math.max(0, (question.options ?? []).findIndex(option => option.id === question.correct_option)),
      explanation: question.explanation ?? "",
    }));
  }, [examPool, requestedExamCount]);
  const examTopicOptions = useMemo(() => {
    const selectedSubjectId = dashboardData?.subjects.find(subject => subject.name === examSubject)?.id;
    return workspaceTopics
      .filter(topic => examSubject === "Todas as matérias" || topic.subject_id === selectedSubjectId)
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [workspaceTopics, examSubject, dashboardData]);
  const examScore = examQuestions.reduce((total, question, index) => total + (examAnswers[index] === question.answer ? 1 : 0), 0);
  const examProgress = examQuestions.length ? Math.round((Object.keys(examAnswers).length / examQuestions.length) * 100) : 0;
  const examAccuracy = examQuestions.length ? Math.round((examScore / examQuestions.length) * 100) : 0;
  const startSession = async (subjectFilter?: string, errorsOnly = false) => {
    if (!supabase) return notify("O banco de dados não está configurado.");
    let pool = workspaceQuestions.filter(question =>
      (errorsOnly || (subjectFilter ? question.subjects?.name === subjectFilter : !selectedSubjects.length || selectedSubjects.includes(question.subjects?.name ?? ""))) &&
      (errorsOnly || !selectedTopics.length || selectedTopics.includes(question.topics?.name ?? "")) &&
      (!errorsOnly || workspaceErrors.some(item => item.question_id === question.id)) &&
      (sessionType === "Todos" || (sessionType === "Flashcards" ? question.type === "flashcard" : question.type === "mcq"))
    );
    if (!pool.length) return notify("Não há questões cadastradas nesse recorte. Importe ou cadastre questões primeiro.");
    const ids = pool.map(question => question.id);
    const { data: states, error: statesError } = await supabase.from("card_states").select("question_id,due,stability,difficulty,elapsed_days,scheduled_days,learning_steps,reps,lapses,state,last_review").in("question_id", ids);
    if (statesError) return notify("Não foi possível consultar o agendamento FSRS: " + statesError.message);
    const cardMap = new Map<string, CardRow>((states ?? []).map(row => [row.question_id, row as CardRow] as [string, CardRow]));
    if (sessionOrder === "Urgência FSRS") {
      pool = pool.filter(question => { const card = cardMap.get(question.id); return !card || new Date(card.due).getTime() <= Date.now() + ((card.state === 1 || card.state === 3) ? 20 * 60 * 1000 : 0); });
    }
    if (sessionOrder === "Aleatória") {
      for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    } else if (sessionOrder === "Urgência FSRS") {
      pool.sort((a,b) => {
        const ca = cardMap.get(a.id), cb = cardMap.get(b.id);
        const rank = (card: CardRow | undefined) => !card ? 2 : new Date(card.due).getTime() <= Date.now() + ((card.state === 1 || card.state === 3) ? 20 * 60 * 1000 : 0) ? (card.state === 1 || card.state === 3 ? 0 : 1) : 3;
        return rank(ca) - rank(cb) || (ca?.due ?? "").localeCompare(cb?.due ?? "");
      });
    } else pool.sort((a,b) => a.created_at.localeCompare(b.created_at));
    if (sessionLimit !== "Sem limite") pool = pool.slice(0, Number(sessionLimit));
    if (!pool.length) return notify("Nenhuma questão disponível após aplicar os limites.");
    const kind: SessionKind = errorsOnly ? "errors" : subjectFilter ? "subject" : selectedTopics.length ? "topic" : "review";
    const created = await supabase.from("study_sessions").insert({ kind, queue: pool.map(question => question.id) }).select("id").single();
    if (created.error) return notify("Não foi possível iniciar a sessão: " + created.error.message);
    const mapped: Question[] = pool.map(question => ({
      id: question.id, subject_id: question.subject_id, topic_id: question.topic_id,
      subject: question.subjects?.name ?? "Sem matéria", topic: question.topics?.name ?? "Sem assunto",
      kind: question.type === "flashcard" ? "Flashcard" : "Múltipla escolha",
      prompt: question.statement, front: question.statement, back: question.back,
      options: (question.options ?? []).map(option => option.text), optionIds: (question.options ?? []).map(option => option.id),
      answer: Math.max(0, (question.options ?? []).findIndex(option => option.id === question.correct_option)),
      explanation: question.explanation ?? "", cardState: cardMap.get(question.id) ?? null,
    }));
    setActiveSessionId(created.data.id); setActiveSessionKind(kind);
    sessionStartedAt.current = Date.now(); sessionQuestionStartedAt.current = Date.now();
    setSessionQuestions(mapped); setSession(true); setSessionIndex(0); setRevealed(false); setSelectedAnswer(null); setConfirmed(false); setSessionRating(null);
  };
  const nextSessionQuestion = async (ratingLabel: string) => {
    const question = sessionQuestions[sessionIndex];
    if (!supabase || !activeSessionId || !question?.id) return notify("Não foi possível identificar a questão da sessão.");
    const rating = Math.max(1, ["Errei", "Difícil", "Bom", "Fácil"].indexOf(ratingLabel) + 1);
    const now = new Date();
    const card = question.cardState ?? null;
    const scheduling = affectsSchedule(activeSessionKind, card, now) ? scheduleReview(card, rating, mergePrefs(goalPreferences).fsrs, now) : null;
    const correct = question.kind === "Flashcard" ? rating > 1 : selectedAnswer === question.answer;
    const { error } = await supabase.rpc("record_answer", { p: {
      id: crypto.randomUUID(), question_id: question.id, session_id: activeSessionId,
      correct, selected: question.kind === "Múltipla escolha" ? question.optionIds?.[selectedAnswer ?? -1] ?? null : null,
      rating, duration_ms: Math.max(0, Date.now() - sessionQuestionStartedAt.current),
      expected_reps: scheduling?.expectedReps ?? 0, card: scheduling?.card ?? null, log: scheduling?.log ?? null,
    }});
    if (error) return notify("Não foi possível registrar a resposta: " + error.message);
    if (!correct) void refreshWorkspaceErrors().catch(error => notify(error instanceof Error ? error.message : "Falha ao atualizar o caderno de erros."));
    await supabase.from("study_sessions").update({ position: sessionIndex + 1, active_ms: Math.max(0, Date.now() - sessionStartedAt.current) }).eq("id", activeSessionId);
    setSessionRating(ratingLabel);
  };
  const closeStudySession = async () => {
    if (supabase && activeSessionId) await supabase.from("study_sessions").update({
      status: "finished", ended_at: new Date().toISOString(), position: sessionIndex,
      active_ms: Math.max(0, Date.now() - sessionStartedAt.current),
    }).eq("id", activeSessionId);
    setSession(false); setActiveSessionId(null); setSessionRating(null); setDashboardRefresh(value => value + 1);
  };
  const startExam = () => {
    if (!examQuestions.length) { notify("Nenhuma questão de múltipla escolha disponível para este filtro."); return; }
    setExamAnswers({}); setExamMarked([]); setExamIndex(0); setExamSavedId(null); setSecondsLeft(Number(examDuration) * 60); setExamMode("running");
  };
  const toggleSubject = (name: string) => setSelectedSubjects(current => current.includes(name) ? current.filter(item => item !== name) : [...current, name]);
  const filteredQuestions = workspaceQuestions.filter(question =>
    selectedSubjects.includes(question.subjects?.name ?? "") &&
    (!selectedTopics.length || selectedTopics.includes(question.topics?.name ?? ""))
  );
  const sessionPool = filteredQuestions.filter(question => sessionType === "Todos" || (sessionType === "Flashcards" ? question.type === "flashcard" : question.type === "mcq"));
  const chosenQuestionCount = Math.min(sessionPool.length, sessionLimit === "Sem limite" ? sessionPool.length : Number(sessionLimit));

  const agendaMonth = new Date(agendaDate + "T12:00:00");
  const agendaYear = agendaMonth.getFullYear();
  const agendaMonthIndex = agendaMonth.getMonth();
  const daysInMonth = new Date(agendaYear, agendaMonthIndex + 1, 0).getDate();
  const allDays = Array.from({ length: monthView ? daysInMonth : 7 }, (_, index) => monthView ? index + 1 : Math.min(daysInMonth - 6, Math.max(1, selectedDay - 3)) + index);
  const dashboardSubjects = dashboardData?.subjects ?? [];
  const chartData = dashboardData?.chart ?? [];
  const subjectAccuracyData = dashboardSubjects.filter(subject => subject.accuracy !== null).map(subject => ({ name: subject.name, accuracy: subject.accuracy ?? 0, answered: subject.answered }));
  const activityDays = dashboardData?.activeDays ?? [];
  const todayKey = [currentTime.getFullYear(), String(currentTime.getMonth() + 1).padStart(2, "0"), String(currentTime.getDate()).padStart(2, "0")].join("-");
  const completedDays = activityDays.filter(day => day.date <= todayKey);
  const weeklyActivityData = completedDays.slice(-7).map(day => ({ day: new Date(day.date + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", ""), respostas: day.count }));
  const weeklyAnswered = weeklyActivityData.reduce((total, day) => total + day.respostas, 0);
  const weeklyProgress = Math.min(100, Math.round(weeklyAnswered / Math.max(1, weeklyGoal) * 100));
  const last30DaysAnswers = completedDays.slice(-30).reduce((sum, day) => sum + day.count, 0);
  const totalQuestions = dashboardSubjects.reduce((sum, subject) => sum + subject.count, 0);
  const totalTopics = dashboardSubjects.reduce((sum, subject) => sum + subject.topics, 0);
  const activeSubjects = dashboardSubjects.filter(subject => subject.count > 0).length;
  const reviewPrioritySubjects = [...dashboardSubjects].filter(subject => subject.due > 0).sort((a, b) => b.due - a.due);
  const pageTitle = page === "Questões" ? "Perguntas e respostas" : page;
  const normalizeSearchText = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
  const searchTerm = normalizeSearchText(searchQuery.trim());
  const matchingPages = (navGroups.map(group => group.items).flat() as { name: Page; icon: typeof RiHome5Line }[])
    .filter(item => !searchTerm || normalizeSearchText(item.name).includes(searchTerm));
  const matchingSubjects = searchTerm ? dashboardSubjects.filter(subject => normalizeSearchText(subject.name).includes(searchTerm)).slice(0, 4) : [];
  const matchingTopics = searchTerm ? workspaceTopics.filter(topic => {
    const subject = dashboardSubjects.find(item => item.id === topic.subject_id);
    return normalizeSearchText(topic.name + " " + (subject?.name ?? "")).includes(searchTerm);
  }).slice(0, 5) : [];
  const matchingQuestions = searchTerm ? workspaceQuestions.filter(question =>
    normalizeSearchText([question.statement, question.back, question.explanation, question.source, ...(question.tags ?? [])].join(" ")).includes(searchTerm)
  ).slice(0, 6) : [];
  const matchingEvents = searchTerm ? savedEvents.filter(event =>
    normalizeSearchText([event.title, event.type, event.date].join(" ")).includes(searchTerm)
  ).slice(0, 4) : [];
  const hasGlobalSearchResults = matchingPages.length + matchingSubjects.length + matchingTopics.length + matchingQuestions.length + matchingEvents.length > 0;
  const hour = String(Math.floor(secondsLeft / 3600)).padStart(2, "0");
  const minute = String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, "0");
  const second = String(secondsLeft % 60).padStart(2, "0");

  const IconButton = ({ children, label, onPress }: { children: ReactNode; label: string; onPress: () => void }) => <Tooltip title={label}><button type="button" className="ss-icon-button" aria-label={label} onClick={onPress}>{children}</button></Tooltip>;
  const pageHeader = (eyebrow: string, title: string, subtitle: string, action?: ReactNode) => <div className="ss-page-heading"><div><span className="ss-eyebrow">{eyebrow}</span><h1>{title}</h1><p>{subtitle}</p></div>{action}</div>;

  const sidebar = <aside className={"ss-sidebar-v2 " + (mobileOpen ? "is-open" : "")}>
    <div className="ss-sidebar-brand">
      <span className="ss-sidebar-brand-mark"><BookOpen size={19} strokeWidth={1.9} /></span>
      <span><b>Study System</b><small>ESPAÇO DE ESTUDOS</small></span>
      <button className="ss-mobile-close" type="button" onClick={() => setMobileOpen(false)} aria-label="Fechar menu"><RiCloseLine size={18} /></button>
    </div>
    <nav className="ss-sidebar-navigation" aria-label="Navegação principal">
      {navGroups.map(group => <section className="ss-sidebar-group" key={group.title}>
        <span className="ss-sidebar-group-label">{group.title}</span>
        {group.items.map(item => { const ItemIcon = item.icon; return <button type="button" key={item.name} className={"ss-sidebar-link " + (page === item.name ? "is-active" : "")} onClick={() => navigate(item.name as Page)}>
          <ItemIcon size={17} strokeWidth={1.8} /><span>{item.name}</span>
          {item.name === "Meu dia" && dashboardData && dashboardData.pendingReviews > 0 && <small>{dashboardData.pendingReviews}</small>}
        </button>; })}
      </section>)}
      <section className="ss-sidebar-group ss-sidebar-subjects">
        <div className="ss-sidebar-group-heading"><span className="ss-sidebar-group-label">Suas matérias</span><small>{dashboardSubjects.length}</small></div>
        {dashboardSubjects.map(subject => <button type="button" className="ss-sidebar-subject" key={subject.id} onClick={() => { navigate("Matérias"); notify(subject.name + " selecionada."); }}><i style={{background:subject.color}} /><span>{subject.name}</span><small>{subject.due}</small></button>)}
        {!dashboardLoading && dashboardSubjects.length === 0 && <p className="ss-sidebar-empty">Nenhuma matéria cadastrada.</p>}
      </section>
    </nav>
    {page === "Painel" && <section className="ss-sidebar-goal-v2"><div><span>META DE HOJE</span><b>{dashboardData?.todayAnswered ?? 0}<small> / {dailyGoal}</small></b></div><div className="ss-sidebar-goal-track"><i style={{width:Math.min(100,Math.round((dashboardData?.todayAnswered ?? 0)/Math.max(1,dailyGoal)*100))+"%"}} /></div><p>{(dashboardData?.todayAnswered ?? 0) >= dailyGoal ? "Meta concluída. Excelente trabalho!" : "Um pouco de cada vez. Continue avançando."}</p><button type="button" onClick={() => navigate("Meu dia")}>Abrir sessão <RiArrowRightLine size={14} /></button></section>}
    <div className="ss-sidebar-footer">
      <div className="ss-sidebar-account"><span className="ss-sidebar-account-avatar">{displayName.trim().split(/\s+/).slice(0,2).map(part => part[0]).join("").toUpperCase()}</span><span className="ss-sidebar-account-copy"><b>{displayName}</b><small>Conta pessoal</small></span><div className="ss-accent-picker"><button ref={accentTriggerRef} type="button" className="ss-accent-trigger" style={{ "--swatch-color": accentOptions.find(option => option.id === accent)?.color ?? "#c2410c" } as CSSProperties} onClick={() => setAccentPickerOpen(open => !open)} aria-label="Alterar cor de destaque" aria-expanded={accentPickerOpen} aria-haspopup="true" title="Cor de destaque"><span /></button></div><button type="button" onClick={() => { void onSignOut(); }} aria-label="Sair da conta" title="Sair"><RiLogoutBoxRLine size={17} /></button></div>
    </div>
  </aside>;

  const greetingHour = currentTime.getHours();
  const greeting = greetingHour < 5 || greetingHour >= 18 ? "Boa noite" : greetingHour < 12 ? "Bom dia" : "Boa tarde";
  const todayAnswered = dashboardData?.todayAnswered ?? 0;
  const dailyProgress = Math.min(100, Math.round(todayAnswered / Math.max(1, dailyGoal) * 100));
  const dashboardBlocks: Record<string, ReactNode> = {
    focus: <section className="ss-dashboard-focus ss-surface">
      <div className="ss-dashboard-focus-main"><div className="ss-section-heading"><div><span className="ss-overline">OBJETIVO DIÁRIO</span><h3>Foco de hoje</h3><p>Acompanhe seu progresso de aprendizagem.</p></div><span className="ss-focus-status"><i />{dailyProgress >= 100 ? "Meta alcançada" : "Em andamento"}</span></div>
      <div className="ss-focus-progress-row"><strong>{dashboardLoading ? "—" : todayAnswered}<small> / {dailyGoal} respostas</small></strong><b>{dashboardLoading ? "—" : dailyProgress + "%"}</b></div><div className="ss-focus-progress-track"><i style={{ width: dailyProgress + "%" }} /></div>
      <div className="ss-focus-bottom"><span>{dashboardLoading ? "Carregando atividade…" : todayAnswered >= dailyGoal ? "Você concluiu a meta de hoje." : "Faltam " + Math.max(0, dailyGoal - todayAnswered) + " respostas para sua meta."}</span><div className="ss-goal-controls" aria-label="Ajustar meta diária"><button type="button" onClick={() => setDailyGoal(value => Math.max(5, value - 5))} aria-label="Diminuir meta em cinco">−</button><span>Meta: {dailyGoal}</span><button type="button" onClick={() => setDailyGoal(value => Math.min(100, value + 5))} aria-label="Aumentar meta em cinco">+</button></div></div></div>
      <div className="ss-dashboard-focus-action"><span className="ss-focus-action-icon"><RiBookOpenLine size={22} /></span><b>Pronto para continuar?</b><p>Retome suas questões e avance no seu próprio ritmo.</p><ActionButton fullWidth onPress={() => navigate("Meu dia")}>Organizar sessão <RiArrowRightLine size={15} /></ActionButton></div>
    </section>,
    consistency: <section className="ss-surface ss-consistency-card">
      <div className="ss-section-heading"><div><span className="ss-overline">HÁBITO DE ESTUDO</span><h3>Sua constância</h3><p>Atividade diária nos últimos 12 meses.</p></div><span className="ss-consistency-badge"><Activity size={14} /> {dashboardLoading ? "…" : dashboardData?.currentStreak ?? 0} dias seguidos</span></div>
      {dashboardError ? <p className="ss-empty-day">Não foi possível carregar a atividade: {dashboardError}</p> : dashboardLoading ? <p className="ss-empty-day">Carregando sua atividade…</p> : <div className="ss-activity-scroll" ref={activityScrollRef}><div className="ss-activity-months"><span>Últimos 12 meses</span><span>Hoje</span></div><div className="ss-activity-grid" role="img" aria-label="Mapa de respostas diárias nos últimos 12 meses">{activityDays.map(day => <span key={day.date} ref={day.date === todayKey ? todayActivityRef : undefined} className={"ss-activity-cell level-" + (day.count === 0 ? 0 : day.count < 5 ? 1 : day.count < 15 ? 2 : day.count < 30 ? 3 : 4)} title={day.date + " · " + day.count + (day.count === 1 ? " resposta" : " respostas")} />)}</div></div>}
      <div className="ss-consistency-stats"><div><b>{dashboardLoading ? "—" : dashboardData?.totalActiveDays ?? 0}</b><span>dias ativos</span></div><div><b>{dashboardLoading ? "—" : dashboardData?.longestStreak ?? 0}</b><span>maior sequência</span></div><div><b>{dashboardLoading ? "—" : activityDays.reduce((sum, day) => sum + day.count, 0)}</b><span>respostas no período</span></div></div>
      <div className="ss-activity-legend"><span>Menos</span>{[0,1,2,3,4].map(level => <i key={level} className={"level-" + level} />)}<span>Mais</span><small>· Cada quadrado representa um dia</small></div>
    </section>,
    agenda: <section className="ss-surface ss-agenda-card">
      <div className="ss-section-heading"><div><span className="ss-overline">PLANEJAMENTO</span><h3>Agenda de estudo</h3><p>{agendaMonth.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</p></div><button className="ss-text-button" onClick={() => setMonthView(value => !value)}>{monthView ? "Ver semana" : "Ver mês"}</button></div>
      <div className={"ss-calendar " + (monthView ? "is-month" : "")}>{monthView && ["D","S","T","Q","Q","S","S"].map((day,index) => <span className="ss-weekday" key={index}>{day}</span>)}{allDays.map(day => <button key={day} onClick={() => { setSelectedDay(day); setAgendaDate([agendaYear, String(agendaMonthIndex + 1).padStart(2, "0"), String(day).padStart(2, "0")].join("-")); }} className={"ss-calendar-day " + (selectedDay === day ? "is-selected" : "") + (savedEvents.some(event => event.date === [agendaYear, String(agendaMonthIndex + 1).padStart(2, "0"), String(day).padStart(2, "0")].join("-")) ? " has-activity" : "")}><small>{monthView ? "" : ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"][new Date(agendaYear, agendaMonthIndex, day).getDay()]}</small><b>{day}</b></button>)}</div>
      <div className="ss-agenda-divider"><div><span className="ss-overline">COMPROMISSOS</span><h4>{new Date(agendaDate + "T12:00:00").toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })}</h4></div><button className="ss-add-event" onClick={() => { setEventDate(agendaDate); setEventOpen(true); }}><RiAddLine size={15} />Adicionar</button></div>
      <div className="ss-timeline">{savedEvents.filter(event => event.date === agendaDate).map(event => <div className="ss-timeline-item" key={event.id}><i className="ss-timeline-dot" /><div><small>{event.time} · {event.type.toUpperCase()}</small><b>{event.title}</b><span>Compromisso adicionado por você</span></div><button onClick={async () => {
        if (!supabase) return;
        const { error } = await supabase.from("events").delete().eq("id", event.id);
        if (error) notify("Não foi possível excluir o evento: " + error.message);
        else { setSavedEvents(current => current.filter(item => item.id !== event.id)); notify("Evento removido."); }
      }} aria-label="Remover evento"><RiCloseLine /></button></div>)}{savedEvents.every(event => event.date !== agendaDate) && <p className="ss-empty-day">Nenhuma atividade planejada para este dia.</p>}</div>
    </section>,
    performance: <section className="ss-surface ss-chart-card">
      <div className="ss-section-heading"><div><span className="ss-overline">DESEMPENHO</span><h3>Evolução dos estudos</h3><p>Questões cadastradas e revisões FSRS por mês.</p></div><div className="ss-chart-tabs" role="tablist" aria-label="Visualização da carga de estudo"><button type="button" role="tab" aria-selected={chartView === "chart"} className={chartView === "chart" ? "is-active" : ""} onClick={() => setChartView("chart")}>Gráfico</button><button type="button" role="tab" aria-selected={chartView === "table"} className={chartView === "table" ? "is-active" : ""} onClick={() => setChartView("table")}>Tabela</button></div></div>
      {chartView === "chart" ? <><div className="ss-chart-legend"><span><i className="legend-main" />Revisões FSRS</span><span><i className="legend-soft" />Novas questões</span></div>{dashboardError ? <p className="ss-empty-day">Não foi possível carregar o histórico: {dashboardError}</p> : dashboardLoading ? <p className="ss-empty-day">Carregando histórico...</p> : chartData.every(row => row.revisoes === 0 && row.novas === 0) ? <p className="ss-empty-day">Ainda não há atividade registrada para exibir.</p> : <div className="ss-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}><defs><linearGradient id="reviewFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--ss-accent)" stopOpacity={0.18} /><stop offset="100%" stopColor="var(--ss-accent)" stopOpacity={0.01} /></linearGradient></defs><CartesianGrid strokeDasharray="3 5" vertical={false} stroke="var(--ss-border)" /><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "var(--ss-muted)", fontSize: 10 }} /><YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--ss-muted)", fontSize: 10 }} /><RechartsTooltip contentStyle={{ borderRadius: 10, border: "1px solid var(--ss-border)", background: "var(--ss-card)", color: "var(--ss-text)", fontSize: 12 }} /><Area type="monotone" dataKey="revisoes" name="Revisões FSRS" stroke="var(--ss-accent)" strokeWidth={2.5} fill="url(#reviewFill)" /><Area type="monotone" dataKey="novas" name="Novas questões" stroke="var(--ss-chart-secondary)" strokeWidth={2} fill="transparent" strokeDasharray="5 4" /></AreaChart></ResponsiveContainer></div>}</> : <div className="ss-chart-table-wrap"><table className="ss-data-table"><thead><tr><th>Mês</th><th>Revisões FSRS</th><th>Novas questões</th></tr></thead><tbody>{chartData.map(row => <tr key={row.month}><th scope="row">{row.month}</th><td>{row.revisoes}</td><td>{row.novas}</td></tr>)}</tbody></table></div>}
    </section>,
    weekly: <section className="ss-surface ss-weekly-card">
      <div className="ss-section-heading"><div><span className="ss-overline">RITMO RECENTE</span><h3>Últimos 7 dias</h3><p>Quantidade de respostas por dia.</p></div><span className="ss-consistency-badge">{weeklyActivityData.reduce((sum, day) => sum + day.respostas, 0)} respostas</span></div>
      {dashboardError ? <p className="ss-empty-day">Não foi possível carregar a atividade semanal.</p> : dashboardLoading ? <p className="ss-empty-day">Carregando atividade…</p> : weeklyActivityData.every(day => day.respostas === 0) ? <p className="ss-empty-day">Ainda não há respostas registradas nesta semana.</p> : <div className="ss-weekly-chart" role="img" aria-label="Respostas registradas em cada um dos últimos sete dias"><ResponsiveContainer width="100%" height="100%"><BarChart data={weeklyActivityData} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}><CartesianGrid strokeDasharray="3 5" vertical={false} stroke="var(--ss-border)" /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "var(--ss-muted)", fontSize: 10 }} /><YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--ss-muted)", fontSize: 10 }} /><RechartsTooltip contentStyle={{ borderRadius: 8, border: "1px solid var(--ss-border)", background: "var(--ss-card)", color: "var(--ss-text)", fontSize: 12 }} /><Bar dataKey="respostas" name="Respostas" fill="var(--ss-chart-primary)" radius={[5,5,0,0]} maxBarSize={34} /></BarChart></ResponsiveContainer></div>}
    </section>,
    priorities: <section className="ss-surface ss-priorities-card">
      <div className="ss-section-heading"><div><span className="ss-overline">REVISÃO</span><h3>Para revisar hoje</h3><p>Matérias com cartões aguardando revisão.</p></div><span className="ss-consistency-badge">{dashboardLoading ? "…" : dashboardData?.pendingReviews ?? 0} pendentes</span></div>
      {dashboardError ? <p className="ss-empty-day">Não foi possível carregar as prioridades.</p> : dashboardLoading ? <p className="ss-empty-day">Calculando prioridades…</p> : reviewPrioritySubjects.length === 0 ? <p className="ss-empty-day">Nenhuma revisão vencida. Aproveite para avançar em questões novas.</p> : <div className="ss-priority-list">{reviewPrioritySubjects.slice(0, 5).map(subject => <div className="ss-priority-row" key={subject.id}><span className="ss-priority-dot" style={{background:subject.color}} /><div className="ss-priority-copy"><b>{subject.name}</b><div className="ss-priority-track"><i style={{width:Math.max(4, Math.round(subject.due / Math.max(1, reviewPrioritySubjects[0].due) * 100)) + "%",background:subject.color}} /></div></div><strong>{subject.due}</strong><button type="button" onClick={() => { setSelectedSubjects([subject.name]); navigate("Meu dia"); }}>Estudar</button></div>)}</div>}
    </section>,
    insights: <section className="ss-surface ss-insights-card">
      <div className="ss-section-heading"><div><span className="ss-overline">ANÁLISE DE DESEMPENHO</span><h3>Como você está evoluindo</h3><p>Indicadores calculados a partir das respostas registradas.</p></div></div>
      <div className="ss-insights-grid">
        <div className="ss-insight-panel"><div className="ss-insight-heading"><b>Respostas por mês</b><span>Últimos 6 meses</span></div>
          {dashboardError ? <p className="ss-empty-day">Não foi possível carregar os dados.</p> : dashboardLoading ? <p className="ss-empty-day">Carregando respostas…</p> : chartData.every(row => row.respostas === 0) ? <p className="ss-empty-day">Ainda não há respostas registradas nesse período.</p> : <div className="ss-insight-chart" role="img" aria-label="Respostas registradas por mês nos últimos seis meses"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}><CartesianGrid strokeDasharray="3 5" vertical={false} stroke="var(--ss-border)" /><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "var(--ss-muted)", fontSize: 10 }} /><YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--ss-muted)", fontSize: 10 }} /><RechartsTooltip contentStyle={{ borderRadius: 8, border: "1px solid var(--ss-border)", background: "var(--ss-card)", color: "var(--ss-text)", fontSize: 12 }} /><Bar dataKey="respostas" name="Respostas" fill="var(--ss-chart-primary)" radius={[4,4,0,0]} maxBarSize={28} /></BarChart></ResponsiveContainer></div>}
        </div>
        <div className="ss-insight-panel"><div className="ss-insight-heading"><b>Precisão por matéria</b><span>Acertos · últimos 12 meses</span></div>
          {dashboardError ? <p className="ss-empty-day">Não foi possível carregar os dados.</p> : dashboardLoading ? <p className="ss-empty-day">Calculando precisão…</p> : subjectAccuracyData.length === 0 ? <p className="ss-empty-day">Responda algumas questões para comparar seu desempenho entre matérias.</p> : <div className="ss-insight-chart" role="img" aria-label="Percentual de acertos por matéria nos últimos doze meses"><ResponsiveContainer width="100%" height="100%"><BarChart data={subjectAccuracyData} layout="vertical" margin={{ top: 4, right: 20, left: 8, bottom: 0 }}><CartesianGrid strokeDasharray="3 5" horizontal={false} stroke="var(--ss-border)" /><XAxis type="number" domain={[0,100]} tickFormatter={value => value + "%"} axisLine={false} tickLine={false} tick={{ fill: "var(--ss-muted)", fontSize: 10 }} /><YAxis type="category" dataKey="name" width={112} axisLine={false} tickLine={false} tick={{ fill: "var(--ss-muted)", fontSize: 10 }} /><RechartsTooltip formatter={(value) => [String(value) + "%", "Precisão"]} contentStyle={{ borderRadius: 8, border: "1px solid var(--ss-border)", background: "var(--ss-card)", color: "var(--ss-text)", fontSize: 12 }} /><Bar dataKey="accuracy" name="Precisão" fill="var(--ss-chart-primary)" radius={[0,4,4,0]} maxBarSize={20} /></BarChart></ResponsiveContainer></div>}
          <div className="ss-insight-footnote">{subjectAccuracyData.map(subject => <span key={subject.name}>{subject.name}: {subject.answered} respostas</span>)}</div>
        </div>
      </div>
    </section>,
    subjects: <section className="ss-surface ss-subject-card">
      <div className="ss-section-heading"><div><span className="ss-overline">CONTEÚDO</span><h3>Matérias</h3><p>Seu acervo de questões por disciplina.</p></div><button className="ss-more-button" onClick={() => navigate("Matérias")} aria-label="Ver matérias"><RiArrowRightLine /></button></div>
      {dashboardSubjects.map(subject => <button key={subject.id} className="ss-subject-row" onClick={() => { setSelectedSubjects([subject.name]); navigate("Meu dia"); }}><i style={{ background: subject.color }} /><span><b>{subject.name}</b><small>{subject.count} questões · {subject.topics} assuntos</small></span><span className="ss-subject-due">{subject.due}<small>pendentes</small></span><RiArrowRightSLine /></button>)}
      {!dashboardLoading && dashboardSubjects.length === 0 && <p className="ss-empty-day">Cadastre uma matéria para visualizar sua distribuição.</p>}
    </section>
  };
  const dashboard = <div className={"ss-dashboard-layout ss-dashboard-redesign ss-dashboard-v3 " + (dashboardCompact ? "is-compact" : "")}>
    <section className="ss-dashboard-welcome"><div className="ss-dashboard-welcome-copy"><span className="ss-overline">SEU ESPAÇO DE APRENDIZAGEM</span><h1>{greeting}, {displayName.split(/\s+/)[0]}.</h1><p>Seu espaço de estudo, organizado para você avançar com clareza e constância.</p><div className="ss-dashboard-date"><CalendarDays size={15} />{currentTime.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</div></div><div className="ss-dashboard-welcome-actions"><ActionButton onPress={() => startSession()}><RiPlayFill size={16} />Começar a estudar</ActionButton></div></section>
    <div className="ss-dashboard-toolbar"><div><b>Seu painel</b><span>Prioridades, rotina e evolução em um só lugar.</span></div><button type="button" className="ss-outline-button" onClick={() => { if (!dashboardCustomizeOpen) { setDashboardDraftOrder(dashboardOrder); setDashboardDraftVisible(dashboardVisible); setDashboardDraftMetricOrder(dashboardMetricOrder); setSelectedDashboardId(null); } setDashboardCustomizeOpen(value => !value); }}><Settings2 size={15} />{dashboardCustomizeOpen ? "Sair da organização" : "Personalizar painel"}</button></div>
    {dashboardCustomizeOpen && <section className="ss-dashboard-editbar" aria-live="polite"><div className="ss-dashboard-editbar-top"><div className="ss-dashboard-editbar-copy"><span className="ss-dashboard-editbar-icon"><Settings2 size={16} /></span><div><b>Organização do painel</b><span>Segure a alça no canto de um card e arraste sobre outro para trocar as posições.</span></div></div><div className="ss-dashboard-editbar-actions"><label className="ss-dashboard-compact-toggle"><input type="checkbox" checked={dashboardCompact} onChange={event => setDashboardCompact(event.target.checked)} /><span>Espaçamento compacto</span></label><button type="button" className="ss-text-button" onClick={() => { const defaults=["priorities","weekly","consistency","agenda","subjects","focus","performance","insights"]; setDashboardDraftVisible(defaults); setDashboardDraftOrder(defaults); setDashboardDraftMetricOrder(["review","activity","library"]); setDashboardCompact(false); }}>Restaurar padrão</button><button type="button" className="ss-outline-button" onClick={() => { setDashboardCustomizeOpen(false); setDashboardDraftOrder(dashboardOrder); setDashboardDraftVisible(dashboardVisible); setDashboardDraftMetricOrder(dashboardMetricOrder); setSelectedDashboardId(null); }}>Cancelar</button><ActionButton onPress={() => { setDashboardOrder(dashboardDraftOrder); setDashboardVisible(dashboardDraftVisible); setDashboardMetricOrder(dashboardDraftMetricOrder); setDashboardCustomizeOpen(false); setSelectedDashboardId(null); notify("Organização do painel salva."); }}>Salvar alterações</ActionButton></div></div><div className="ss-dashboard-hidden-cards"><span>Cards ocultos</span>{dashboardDraftOrder.filter(id => !dashboardDraftVisible.includes(id)).map(id => <button type="button" key={id} onClick={() => setDashboardDraftVisible(current => [...current,id])}>+ {({focus:"Foco de hoje",consistency:"Sua constância",agenda:"Agenda de estudo",performance:"Evolução dos estudos",weekly:"Últimos 7 dias",priorities:"Prioridades de estudo",insights:"Análise de desempenho",subjects:"Matérias"} as Record<string,string>)[id]}</button>)}{dashboardDraftOrder.every(id => dashboardDraftVisible.includes(id)) && <small>Nenhum card oculto</small>}</div></section>}
    <section className={"ss-dashboard-metrics " + (dashboardCustomizeOpen ? "is-arranging" : "")} aria-label="Resumo de desempenho">
       <article className={"ss-metric-group ss-metric-group-review " + (dragOverMetricId==="review" ? "is-drop-target " : "") + (draggedMetricId==="review" ? "is-dragging " : "")} style={{ order: dashboardCustomizeOpen ? dashboardDraftMetricOrder.indexOf("review") : dashboardMetricOrder.indexOf("review") }} onDragOver={event => { if(dashboardCustomizeOpen && draggedMetricId) event.preventDefault(); }} onDragEnter={() => { if(dashboardCustomizeOpen && draggedMetricId && draggedMetricId!=="review") setDragOverMetricId("review"); }} onDrop={event => { if(!dashboardCustomizeOpen) return; event.preventDefault(); const source=draggedMetricId || event.dataTransfer.getData("text/plain"); if(source) moveDashboardMetric(source,"review"); setDraggedMetricId(null); setDragOverMetricId(null); }}> <button type="button" className="ss-metric-drag-handle" draggable={dashboardCustomizeOpen} aria-label="Mover card Revisão" title="Arraste para trocar de posição" onDragStart={event => { setDraggedMetricId("review"); event.dataTransfer.effectAllowed="move"; event.dataTransfer.setData("text/plain","review"); }} onDragEnd={() => { setDraggedMetricId(null); setDragOverMetricId(null); }} onKeyDown={event => { if(event.key==="ArrowLeft" || event.key==="ArrowRight"){event.preventDefault();moveDashboardMetricWithKeyboard("review",event.key==="ArrowLeft"?"left":"right");} }}><span aria-hidden="true">⠿</span></button>
         <header className="ss-metric-group-heading"><span className="ss-metric-group-icon"><RiFlashlightLine size={18} /></span><div><small>PRIORIDADE</small><h3>Revisão</h3></div></header>
         <div className="ss-metric-primary"><span>Revisões pendentes</span><strong>{dashboardLoading ? "…" : dashboardData?.pendingReviews ?? "—"}</strong><small>Cartões aguardando revisão</small></div>
         <div className="ss-metric-details"><div><span>Taxa de acerto</span><b>{dashboardLoading ? "…" : dashboardData?.accuracy == null ? "—" : dashboardData.accuracy + "%"}</b></div></div>
       </article>
       <article className={"ss-metric-group ss-metric-group-activity " + (dragOverMetricId==="activity" ? "is-drop-target " : "") + (draggedMetricId==="activity" ? "is-dragging " : "")} style={{ order: dashboardCustomizeOpen ? dashboardDraftMetricOrder.indexOf("activity") : dashboardMetricOrder.indexOf("activity") }} onDragOver={event => { if(dashboardCustomizeOpen && draggedMetricId) event.preventDefault(); }} onDragEnter={() => { if(dashboardCustomizeOpen && draggedMetricId && draggedMetricId!=="activity") setDragOverMetricId("activity"); }} onDrop={event => { if(!dashboardCustomizeOpen) return; event.preventDefault(); const source=draggedMetricId || event.dataTransfer.getData("text/plain"); if(source) moveDashboardMetric(source,"activity"); setDraggedMetricId(null); setDragOverMetricId(null); }}> <button type="button" className="ss-metric-drag-handle" draggable={dashboardCustomizeOpen} aria-label="Mover card Atividade" title="Arraste para trocar de posição" onDragStart={event => { setDraggedMetricId("activity"); event.dataTransfer.effectAllowed="move"; event.dataTransfer.setData("text/plain","activity"); }} onDragEnd={() => { setDraggedMetricId(null); setDragOverMetricId(null); }} onKeyDown={event => { if(event.key==="ArrowLeft" || event.key==="ArrowRight"){event.preventDefault();moveDashboardMetricWithKeyboard("activity",event.key==="ArrowLeft"?"left":"right");} }}><span aria-hidden="true">⠿</span></button>
         <header className="ss-metric-group-heading"><span className="ss-metric-group-icon"><RiTimeLine size={18} /></span><div><small>CONSISTÊNCIA</small><h3>Atividade</h3></div></header>
         <div className="ss-metric-primary"><span>Respostas em 30 dias</span><strong>{dashboardLoading ? "…" : last30DaysAnswers}</strong><small>Volume de prática recente</small></div>
         <div className="ss-metric-details"><div><span>Estudo hoje</span><b>{dashboardLoading ? "…" : (dashboardData?.studyMinutes ?? 0) + " min"}</b></div><div><span>Dias ativos · 12 meses</span><b>{dashboardLoading ? "…" : dashboardData?.totalActiveDays ?? 0}</b></div></div>
       </article>
       <article className={"ss-metric-group ss-metric-group-library " + (dragOverMetricId==="library" ? "is-drop-target " : "") + (draggedMetricId==="library" ? "is-dragging " : "")} style={{ order: dashboardCustomizeOpen ? dashboardDraftMetricOrder.indexOf("library") : dashboardMetricOrder.indexOf("library") }} onDragOver={event => { if(dashboardCustomizeOpen && draggedMetricId) event.preventDefault(); }} onDragEnter={() => { if(dashboardCustomizeOpen && draggedMetricId && draggedMetricId!=="library") setDragOverMetricId("library"); }} onDrop={event => { if(!dashboardCustomizeOpen) return; event.preventDefault(); const source=draggedMetricId || event.dataTransfer.getData("text/plain"); if(source) moveDashboardMetric(source,"library"); setDraggedMetricId(null); setDragOverMetricId(null); }}> <button type="button" className="ss-metric-drag-handle" draggable={dashboardCustomizeOpen} aria-label="Mover card Acervo" title="Arraste para trocar de posição" onDragStart={event => { setDraggedMetricId("library"); event.dataTransfer.effectAllowed="move"; event.dataTransfer.setData("text/plain","library"); }} onDragEnd={() => { setDraggedMetricId(null); setDragOverMetricId(null); }} onKeyDown={event => { if(event.key==="ArrowLeft" || event.key==="ArrowRight"){event.preventDefault();moveDashboardMetricWithKeyboard("library",event.key==="ArrowLeft"?"left":"right");} }}><span aria-hidden="true">⠿</span></button>
         <header className="ss-metric-group-heading"><span className="ss-metric-group-icon"><RiBookOpenLine size={18} /></span><div><small>CONTEÚDO</small><h3>Acervo</h3></div></header>
         <div className="ss-metric-primary"><span>Questões cadastradas</span><strong>{dashboardLoading ? "…" : totalQuestions}</strong><small>Em todas as matérias</small></div>
         <div className="ss-metric-details"><div><span>Assuntos mapeados</span><b>{dashboardLoading ? "…" : totalTopics}</b></div><div><span>Matérias ativas</span><b>{dashboardLoading ? "…" : activeSubjects}</b></div></div>
       </article>
     </section>
    <div className={"ss-dashboard-blocks " + (dashboardCustomizeOpen ? "is-arranging" : "")}>{(dashboardCustomizeOpen ? dashboardDraftOrder : dashboardOrder).filter(id => (dashboardCustomizeOpen ? dashboardDraftVisible : dashboardVisible).includes(id)).map(id => <div className={"ss-dashboard-block block-" + id + (dashboardCustomizeOpen ? " is-arranging" : "") + (dragOverDashboardId===id ? " is-drop-target" : "") + (draggedDashboardId===id ? " is-dragging" : "") + (selectedDashboardId===id ? " is-selected" : "")} key={id} onDragOver={event => { if (dashboardCustomizeOpen && draggedDashboardId) event.preventDefault(); }} onDragEnter={() => { if (dashboardCustomizeOpen && draggedDashboardId && draggedDashboardId!==id) setDragOverDashboardId(id); }} onDrop={event => { if (!dashboardCustomizeOpen) return; event.preventDefault(); const source=draggedDashboardId || event.dataTransfer.getData("text/plain"); if(source) moveDashboardItem(source,id); setDraggedDashboardId(null); setDragOverDashboardId(null); }}>{dashboardCustomizeOpen && <><button type="button" className="ss-dashboard-card-handle" draggable aria-label={"Mover card " + ({focus:"Foco de hoje",consistency:"Sua constância",agenda:"Agenda de estudo",performance:"Evolução dos estudos",weekly:"Últimos 7 dias",priorities:"Prioridades de estudo",insights:"Análise de desempenho",subjects:"Matérias"} as Record<string,string>)[id]} aria-pressed={selectedDashboardId===id} title="Arraste para trocar de posição" onClick={() => setSelectedDashboardId(id)} onDragStart={event => { setDraggedDashboardId(id); setSelectedDashboardId(id); event.dataTransfer.effectAllowed="move"; event.dataTransfer.setData("text/plain",id); }} onDragEnd={() => { setDraggedDashboardId(null); setDragOverDashboardId(null); }} onKeyDown={event => { const keys: Record<string,"left"|"right"|"up"|"down">={ArrowLeft:"left",ArrowRight:"right",ArrowUp:"up",ArrowDown:"down"}; const direction=keys[event.key]; if(direction){event.preventDefault();moveDashboardWithKeyboard(id,direction);} }}><span aria-hidden="true">⠿</span><small>arrastar</small></button><button type="button" className="ss-dashboard-card-hide" onClick={() => setDashboardDraftVisible(current => current.filter(value => value!==id))} aria-label="Ocultar card">×</button></>}{dashboardBlocks[id]}</div>)}</div>
  </div>;
  const studyPage = <>
    {pageHeader("SESSÃO PERSONALIZADA", "Prepare seu próximo bloco.", "Defina o recorte de conteúdo. O Study System organiza o restante.", <span className="ss-live-pill"><i />CONFIGURAÇÃO DA SESSÃO</span>)}
    <div className="ss-study-layout">
      <div className="ss-study-main">
        <section className="ss-surface ss-builder-card">
          <div className="ss-section-heading"><div><span className="ss-overline">01 / CONFIGURAÇÃO</span><h3>O que vamos estudar?</h3><p>Combine matérias, assuntos e critérios de revisão.</p></div><span className="ss-step-mark">01</span></div>
          <Segmented block value={builderTab} onChange={value => setBuilderTab(String(value))} options={[{ label: "Por matéria", value: "Matérias" }, { label: "Por assunto", value: "Assuntos" }, { label: "Avançado", value: "Avançado" }]} />
          {builderTab === "Matérias" && <div className="ss-choice-list">{dashboardSubjects.map(subject => <label key={subject.name} className="ss-choice-row"><input type="checkbox" checked={selectedSubjects.includes(subject.name)} onChange={() => toggleSubject(subject.name)} /><i style={{ background: subject.color }} /><span><b>{subject.name}</b><small>{subject.count} questões disponíveis</small></span><strong>{subject.due} <small>pendentes</small></strong></label>)}</div>}
          {builderTab === "Assuntos" && <div className="ss-topic-grid">{dashboardSubjects.filter(subject => selectedSubjects.includes(subject.name)).flatMap(subject => workspaceTopics.filter(topic => topic.subject_id === subject.id).map(topic => topic.name).map(topic => <label key={subject.id + topic} className={"ss-topic-chip " + (selectedTopics.includes(topic) ? "is-selected" : "")}><input type="checkbox" checked={selectedTopics.includes(topic)} onChange={() => setSelectedTopics(current => current.includes(topic) ? current.filter(item => item !== topic) : [...current, topic])} /><span>{topic}</span><small>{subject.name}</small></label>))}{!selectedSubjects.length && <p className="ss-helper-text">Selecione ao menos uma matéria na aba anterior.</p>}</div>}
          {builderTab === "Avançado" && <div className="ss-advanced-grid"><label>Limite da sessão<select value={sessionLimit} onChange={event => setSessionLimit(event.target.value)}><option value="10">10 cartões</option><option value="20">20 cartões</option><option value="30">30 cartões</option><option value="50">50 cartões</option><option value="Sem limite">Sem limite</option></select></label><label>Ordem de apresentação<select value={sessionOrder} onChange={event => { setSessionOrder(event.target.value); setGoalPreferences(current => ({ ...current, session_order: event.target.value })); }}><option>Urgência FSRS</option><option>Aleatória</option><option>Ordem de cadastro</option></select></label><label>Tipo de questão<select value={sessionType} onChange={event => setSessionType(event.target.value)}><option>Todos</option><option>Flashcards</option><option>Múltipla escolha</option></select></label><label>Novas por sessão<input type="number" min="0" max="50" defaultValue="10" /></label><label>Tempo estimado<input value={Math.max(1, chosenQuestionCount * 1.2).toFixed(0) + " min"} readOnly /></label></div>}
          <div className="ss-builder-footer"><div><b>{sessionPool.length} itens no recorte</b><span>{chosenQuestionCount ? "Estimativa de " + chosenQuestionCount + " questões" : "Nenhuma questão corresponde aos filtros selecionados"}</span></div><ActionButton disabled={!selectedSubjects.length} onPress={startSession}><RiPlayFill size={16} />Iniciar sessão</ActionButton></div>
        </section>
        <section className="ss-surface ss-queue-card"><div className="ss-section-heading"><div><span className="ss-overline">02 / PRÓXIMAS REVISÕES</span><h3>Fila pendente</h3><p>Revisões vencidas por matéria, calculadas a partir do FSRS.</p></div><span className="ss-count-bubble">{dashboardData?.pendingReviews ?? 0}</span></div>{dashboardSubjects.map(subject => <div className="ss-queue-row" key={subject.name}><span><i style={{ background: subject.color }} /><b>{subject.name}</b></span><div className="ss-queue-bar"><i style={{ width: (subject.due / 9 * 100) + "%", background: subject.color }} /></div><strong>{subject.due}</strong><button onClick={() => startSession(subject.name)}>Revisar</button></div>)}</section>
      </div>
      <aside className="ss-study-aside">
        <section className="ss-surface ss-daily-card"><span className="ss-overline">META DE HOJE</span><h3>Pequenos blocos, grande progresso.</h3><div className="ss-progress-ring"><Progress type="circle" percent={dailyProgress} size={154} strokeWidth={8} strokeColor="var(--ss-accent)" trailColor="var(--ss-track)" format={() => <span className="ss-ring-content"><b>{todayAnswered}/{dailyGoal}</b><small>respostas</small></span>} /></div><div className="ss-daily-caption"><span>Concluído</span><b>{dailyProgress}%</b></div><div className="ss-daily-track"><i style={{ width: dailyProgress + "%" }} /></div><div className="ss-daily-stats"><span><b>{Math.max(0, dailyGoal - todayAnswered)}</b><small>restantes</small></span><span><b>{dashboardData?.pendingReviews ?? 0}</b><small>revisões pendentes</small></span></div><ActionButton fullWidth onPress={startSession}><RiPlayFill size={16} />Continuar revisões</ActionButton><p className="ss-shortcut-hint"><RiFlashlightLine /> Espaço revela · 1–4 seleciona · Enter confirma</p></section>
        <section className="ss-note-card"><RiSparkling2Line size={18} /><div><b>Uma dica de estudo</b><p>Intercale recuperação ativa com leitura breve da explicação. Tente responder antes de revelar.</p></div></section>
      </aside>
    </div>
  </>;

  const examsPage = <>
    {pageHeader("AVALIAÇÃO DE DESEMPENHO", "Simulados com propósito.", "Monte uma prova, acompanhe seu tempo e transforme o resultado em revisão.", <span className="ss-live-pill"><i />MODO DE TREINO</span>)}
    {examMode === "setup" && <div className="ss-exam-layout"><section className="ss-surface ss-exam-setup"><div className="ss-section-heading"><div><span className="ss-overline">NOVA AVALIAÇÃO</span><h3>Configure seu simulado</h3><p>Escolha o tamanho e o tempo disponível.</p></div><span className="ss-step-mark">01</span></div><div className="ss-exam-fields">
      <label>Nome do simulado<input value={examName} onChange={event => setExamName(event.target.value)} /></label>
      <label>Matéria<select value={examSubject} onChange={event => { setExamSubject(event.target.value); setExamTopic("all"); }}><option>Todas as matérias</option>{dashboardSubjects.map(subject => <option key={subject.id} value={subject.name}>{subject.name}</option>)}</select></label>
      <label>Assunto<select value={examTopic} onChange={event => setExamTopic(event.target.value)}><option value="all">Todos os assuntos</option>{examTopicOptions.map(topic => <option key={topic.id} value={topic.id}>{topic.name}{examSubject === "Todas as matérias" ? " · " + (dashboardSubjects.find(subject => subject.id === topic.subject_id)?.name ?? "Matéria") : ""}</option>)}</select></label>
      <label>Quantidade de questões<input type="number" min="1" max={examAvailableCount || undefined} step="1" inputMode="numeric" value={examCount} onChange={event => setExamCount(event.target.value)} placeholder="Ex.: 35" /></label>
      <label>Tempo limite<select value={examDuration} onChange={event => setExamDuration(event.target.value)}><option value="15">15 minutos</option><option value="30">30 minutos</option><option value="45">45 minutos</option><option value="60">60 minutos</option></select></label>
    </div>
    <div className="ss-exam-availability"><span>{examAvailableCount} questões de múltipla escolha disponíveis neste recorte</span><b>{examQuestions.length} selecionadas para o simulado</b></div>
    <div className="ss-exam-summary"><div><span>Questões no simulado</span><b>{examQuestions.length}</b></div><div><span>Tempo total</span><b>{examDuration} min</b></div><div><span>Ritmo sugerido</span><b>{examQuestions.length ? Math.round(Number(examDuration) / examQuestions.length) + " min/questão" : "—"}</b></div></div>
    <ActionButton disabled={!examQuestions.length} onPress={startExam}><RiPlayFill size={16} />{examQuestions.length ? "Começar simulado" : examAvailableCount ? "Informe a quantidade" : "Sem questões disponíveis"}</ActionButton>
    <p className="ss-helper-text">{examAvailableCount ? "As questões são sorteadas dentro da matéria e do assunto escolhidos. Se pedir mais do que existe, o simulado usará todas as disponíveis." : "Não há questões de múltipla escolha com resposta cadastrada nesse recorte. Escolha outra matéria ou assunto, ou cadastre mais questões."}</p></section><aside className="ss-surface ss-exam-aside"><div className="ss-exam-art"><RiFileList3Line size={38} /><span>TESTE SEU DOMÍNIO</span></div><h3>Simular também é estudar.</h3><p>Responda sem consultar materiais, marque questões para voltar e use o relatório final para identificar lacunas.</p><div className="ss-exam-benefit"><RiBookmarkLine /> Marcação para revisão</div><div className="ss-exam-benefit"><RiTimeLine /> Cronômetro visível</div><div className="ss-exam-benefit"><RiBarChartBoxLine /> Resultado por questão</div></aside></div>}
    {examMode === "setup" && <section className="ss-surface ss-exam-history"><div className="ss-section-heading"><div><span className="ss-overline">SEU HISTÓRICO</span><h3>Simulados anteriores</h3><p>Resultados salvos na sua conta.</p></div><span className="ss-count-bubble">{examHistory.length}</span></div>{examHistoryLoading ? <p className="ss-empty-day">Carregando histórico…</p> : examHistory.length ? <div className="ss-exam-history-list">{examHistory.map(exam => { const correct = exam.items.filter(item => item.correct).length; const total = exam.items.length; const accuracy = total ? Math.round(correct / total * 100) : 0; return <article key={exam.id}><div><b>{exam.title}</b><small>{new Date(exam.started_at).toLocaleDateString("pt-BR")} · {total} questões · {Math.floor(exam.elapsed_s / 60)} min</small></div><strong>{accuracy}%<small>{correct}/{total} acertos</small></strong></article>; })}</div> : <div className="ss-workspace-empty"><b>Nenhum simulado concluído</b><p>Quando você finalizar seu primeiro simulado, o resultado ficará registrado aqui.</p></div>}</section>}
    {examMode === "running" && <section className="ss-surface ss-exam-running"><div className="ss-exam-run-top"><div><span className="ss-overline">SIMULADO EM ANDAMENTO</span><h3>{examName.trim() || "Simulado"}</h3></div><div className="ss-exam-clock"><RiTimeLine />{hour}:{minute}:{second}</div><button className="ss-finish-button" onClick={() => void finishExam()} disabled={examSaving}>{examSaving ? "Salvando…" : "Finalizar prova"}</button></div><Progress percent={examProgress} showInfo={false} strokeColor="var(--ss-accent)" /><div className="ss-exam-body"><nav className="ss-exam-question-nav"><b>QUESTÕES</b><div>{examQuestions.map((_, index) => <button key={index} onClick={() => setExamIndex(index)} className={(examIndex === index ? "is-current " : "") + (examAnswers[index] !== undefined ? "is-answered" : "") + (examMarked.includes(index) ? "is-marked" : "")}>{index + 1}</button>)}</div><small>{Object.keys(examAnswers).length} de {examQuestions.length} respondidas</small></nav><article className="ss-exam-question"><div className="ss-question-meta"><span>QUESTÃO {examIndex + 1} / {examQuestions.length}</span><button onClick={() => setExamMarked(current => current.includes(examIndex) ? current.filter(value => value !== examIndex) : [...current, examIndex])}><RiBookmarkLine />{examMarked.includes(examIndex) ? "Marcada" : "Marcar para revisar"}</button></div><span className="ss-question-subject">{examQuestions[examIndex].subject} · {examQuestions[examIndex].topic}</span><h2>{examQuestions[examIndex].prompt}</h2><div className="ss-exam-options">{(examQuestions[examIndex].options || [examQuestions[examIndex].front || "", examQuestions[examIndex].back || ""]).map((option, index) => <button key={index} className={examAnswers[examIndex] === index ? "is-selected" : ""} onClick={() => setExamAnswers(current => ({ ...current, [examIndex]: index }))}><b>{String.fromCharCode(65 + index)}</b><span>{option}</span>{examAnswers[examIndex] === index && <RiCheckLine />}</button>)}</div><div className="ss-exam-question-footer"><button onClick={() => setExamIndex(index => Math.max(0, index - 1))} disabled={examIndex === 0}><RiArrowLeftLine />Anterior</button><button onClick={() => examIndex === examQuestions.length - 1 ? finishExam() : setExamIndex(index => index + 1)}>{examIndex === examQuestions.length - 1 ? "Concluir" : "Próxima questão"}<RiArrowRightLine /></button></div></article></div></section>}
    {examMode === "result" && <section className="ss-surface ss-exam-result"><span className="ss-overline">RELATÓRIO DO SIMULADO · {examSavedId ? "SALVO" : "NÃO SALVO"}</span><div className="ss-result-score"><div><b>{examAccuracy}%</b><span>{examScore} de {examQuestions.length} acertos</span></div></div><h2>{examAccuracy >= 70 ? "Bom trabalho. Continue refinando." : "Seu próximo avanço começa aqui."}</h2><p>Revise as questões erradas e retome os assuntos com maior dificuldade.</p><p className="ss-exam-saved-note">{examSavedId ? "Resultado registrado no histórico da sua conta." : "Este resultado ainda não foi gravado."}</p><div className="ss-result-grid">{examQuestions.map((question, index) => <article key={index} className={examAnswers[index] === question.answer ? "is-correct" : "is-wrong"}><span>Questão {index + 1}</span><b>{examAnswers[index] === question.answer ? "Correta" : "Rever"}</b><small>{question.topic}</small></article>)}</div><div className="ss-result-actions"><button className="ss-outline-button" onClick={() => { setExamMode("setup"); setExamAnswers({}); setExamSavedId(null); }}>Novo simulado</button><ActionButton onPress={() => { setExamMode("setup"); navigate("Meu dia"); }}>Revisar conteúdo</ActionButton></div></section>}
  </>;


  const filteredSubjects = dashboardSubjects.filter(subject => subject.name.toLowerCase().includes(subjectSearch.toLowerCase()));
  const activeSubject = dashboardSubjects.find(subject => subject.name === selectedSubjectName) ?? null;
  const filteredQuestionBank = workspaceQuestions.filter(question => {
    const searchable = [question.statement, question.back, question.explanation, question.notes, question.source, question.subjects?.name ?? "", question.topics?.name ?? "", ...(question.tags ?? [])].join(" ").toLowerCase();
    return searchable.includes(questionSearch.trim().toLowerCase())
      && (questionKindFilter === "Todas" || (questionKindFilter === "Flashcard" ? question.type === "flashcard" : question.type === "mcq"))
      && (questionSubjectFilter === "Todas" || question.subject_id === questionSubjectFilter)
      && (questionTopicFilter === "Todos" || question.topic_id === questionTopicFilter)
      && (questionDifficultyFilter === "Todas" || question.difficulty === Number(questionDifficultyFilter))
      && (questionFavoriteFilter === "Todas" || (questionFavoriteFilter === "Favoritas" ? question.favorite : !question.favorite))
      && (questionTagFilter === "Todas" || (question.tags ?? []).includes(questionTagFilter));
  });
  const selectedVisibleQuestions = filteredQuestionBank.filter(question => selectedQuestionIds.has(question.id));
  const questionFilterActive = Boolean(questionSearch.trim() || questionKindFilter !== "Todas" || questionSubjectFilter !== "Todas" || questionTopicFilter !== "Todos" || questionDifficultyFilter !== "Todas" || questionFavoriteFilter !== "Todas" || questionTagFilter !== "Todas");
  const questionTags = [...new Set(workspaceQuestions.flatMap(question => question.tags ?? []))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const visibleQuestionIds = filteredQuestionBank.map(question => question.id);
  const allVisibleQuestionsSelected = visibleQuestionIds.length > 0 && visibleQuestionIds.every(id => selectedQuestionIds.has(id));
  const librarySubjects = dashboardSubjects.map(subject => ({ name: subject.name, color: subject.color, count: subject.count, due: subject.due, topics: workspaceTopics.filter(topic => topic.subject_id === subject.id).map(topic => topic.name) })).filter(subject => (subject.name + " " + subject.topics.join(" ")).toLowerCase().includes(librarySearch.toLowerCase()));
  const calendarFirstDay = new Date(agendaYear, agendaMonthIndex, 1).getDay();
  const calendarDays = [...Array(calendarFirstDay).fill(null), ...Array.from({ length: daysInMonth }, (_, index) => index + 1)];
  const selectedDateKey = [agendaYear, String(agendaMonthIndex + 1).padStart(2, "0"), String(selectedDay).padStart(2, "0")].join("-");
  const selectedEvents = savedEvents.filter(event => event.date === selectedDateKey).sort((a, b) => a.time.localeCompare(b.time));
  const updateCalendarMonth = (offset: number) => { const next = new Date(agendaYear, agendaMonthIndex + offset, 1); setAgendaDate([next.getFullYear(), String(next.getMonth() + 1).padStart(2, "0"), "01"].join("-")); setSelectedDay(1); };
  const setWeeklyTarget = (value: number) => { const next = Math.max(20, Math.min(500, value)); setWeeklyGoal(next); window.localStorage.setItem("study-system:weekly-goal", String(next)); };
  const closeEventDialog = () => { if (eventSaving) return; setEventOpen(false); setEditingEventId(null); };
  const openNewEvent = (date = selectedDateKey) => {
    setEditingEventId(null); setEventTitle(""); setEventType("Estudo"); setEventTime("14:00"); setEventDate(date); setEventOpen(true);
  };
  const openEventEditor = (event: { id: string; date: string; title: string; time: string; type: string }) => {
    setEditingEventId(event.id); setEventTitle(event.title); setEventType(event.type);
    setEventTime(event.time === "—" ? "" : event.time); setEventDate(event.date); setEventOpen(true);
  };
  const saveCalendarEvent = async () => {
    if (!eventTitle.trim()) return notify("Informe um título para o compromisso.");
    if (!eventDate) return notify("Escolha a data do compromisso.");
    if (eventSaving) return;
    if (!supabase) return notify("Banco de dados não configurado.");
    setEventSaving(true);
    const payload = { title: eventTitle.trim(), date: eventDate, start_time: eventTime || null, type: eventType };
    try {
      if (editingEventId) {
        const { error } = await supabase.from("events").update(payload).eq("id", editingEventId);
        if (error) throw new Error(error.message);
        setSavedEvents(current => current.map(event => event.id === editingEventId
          ? { ...event, date: eventDate, title: payload.title, time: eventTime || "—", type: eventType }
          : event));
        notify("Compromisso atualizado.");
      } else {
        const { data, error } = await supabase.from("events").insert(payload).select("id").single();
        if (error || !data) throw new Error(error?.message ?? "Não foi possível salvar o compromisso.");
        setSavedEvents(current => [...current, { id: data.id, date: eventDate, title: payload.title, time: eventTime || "—", type: eventType }]);
        notify("Evento salvo na agenda.");
      }
      setAgendaDate(eventDate);
      const [, , day] = eventDate.split("-").map(Number);
      setSelectedDay(day);
      setEventOpen(false); setEditingEventId(null); setEventTitle("");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Não foi possível salvar o compromisso.");
    } finally { setEventSaving(false); }
  };
  const removeCalendarEvent = async (event: { id: string; title: string }) => {
    if (!supabase || !window.confirm("Excluir o compromisso \"" + event.title + "\"?")) return;
    const { error } = await supabase.from("events").delete().eq("id", event.id);
    if (error) notify("Não foi possível excluir o compromisso: " + error.message);
    else { setSavedEvents(current => current.filter(item => item.id !== event.id)); notify("Compromisso excluído."); }
  };

  const calendarPage = <>
    {pageHeader("PLANEJAMENTO", "Calendário de estudos", "Organize revisões, sessões e compromissos em uma visão mensal.", <ActionButton onPress={() => openNewEvent()}><RiAddLine size={16} />Novo evento</ActionButton>)}
    <div className="ss-workspace-grid ss-calendar-workspace">
      <section className="ss-surface ss-workspace-card"><div className="ss-section-heading"><div><span className="ss-overline">AGENDA MENSAL</span><h3>{agendaMonth.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</h3><p>Selecione um dia para consultar sua programação.</p></div><div className="ss-calendar-controls"><button onClick={() => updateCalendarMonth(-1)} aria-label="Mês anterior"><RiArrowLeftLine /></button><button onClick={() => updateCalendarMonth(1)} aria-label="Próximo mês"><RiArrowRightLine /></button></div></div><div className="ss-calendar-weekdays">{["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map(day => <span key={day}>{day}</span>)}</div><div className="ss-calendar ss-calendar-full">{calendarDays.map((day, index) => day === null ? <span key={"blank-" + index} /> : <button key={day} className={"ss-calendar-day " + (selectedDay === day ? "is-selected " : "") + (savedEvents.some(event => event.date === [agendaYear, String(agendaMonthIndex + 1).padStart(2, "0"), String(day).padStart(2, "0")].join("-")) ? "has-activity" : "")} onClick={() => setSelectedDay(day)}><small>{new Date(agendaYear, agendaMonthIndex, day).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")}</small><b>{day}</b></button>)}</div><div className="ss-calendar-legend"><span><i />Evento agendado</span><span><i className="is-selected" />Dia selecionado</span></div></section>
      <aside className="ss-surface ss-workspace-card"><span className="ss-overline">PROGRAMAÇÃO DO DIA</span><h3>{new Date(selectedDateKey + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}</h3>{selectedEvents.length ? selectedEvents.map(event => <article className="ss-agenda-event" key={event.id}><span>{event.time}</span><div><b>{event.title}</b><small>{event.type}</small><div className="ss-agenda-event-actions"><button type="button" className="ss-text-button" onClick={() => openEventEditor(event)}>Editar</button><button type="button" className="ss-text-button ss-agenda-delete" onClick={() => void removeCalendarEvent(event)}>Excluir</button></div></div></article>) : <div className="ss-workspace-empty"><span className="ss-workspace-empty-icon"><CalendarDays size={17} /></span><b>Nenhum compromisso neste dia</b><p>Adicione uma sessão, revisão ou prova para organizar sua rotina.</p><button className="ss-outline-button" onClick={() => { setEventDate(selectedDateKey); setEventOpen(true); }}><RiAddLine />Adicionar evento</button></div>}<div className="ss-agenda-summary"><span>Eventos neste mês</span><b>{savedEvents.filter(event => event.date.startsWith(agendaDate.slice(0, 7))).length}</b></div></aside>
    </div>
  </>;

  const subjectsPage = <>
    {pageHeader("CONTEÚDO", "Matérias", "Gerencie suas áreas de estudo e acompanhe o volume de questões por conteúdo.", <ActionButton onPress={() => setSubjectEditor({ name: "", color: accentOptions.find(option => option.id === accent)?.color ?? "#c2410c" })}><RiAddLine size={16} />Nova matéria</ActionButton>)}
    <section className="ss-surface ss-workspace-toolbar"><div className="ss-search-field"><RiSearchLine /><input value={subjectSearch} onChange={event => setSubjectSearch(event.target.value)} placeholder="Buscar matéria..." /></div><span className="ss-result-count">{filteredSubjects.length} matérias</span></section>
    {activeSubject ? <section className="ss-surface ss-workspace-card"><button className="ss-back-link" onClick={() => setSelectedSubjectName(null)}><RiArrowLeftLine />Todas as matérias</button><div className="ss-subject-detail-heading"><i style={{ background: activeSubject.color }} /><div><span className="ss-overline">VISÃO DA MATÉRIA</span><h2>{activeSubject.name}</h2><p>{activeSubject.topics} assuntos cadastrados</p></div><div className="ss-subject-detail-actions"><button className="ss-outline-button" onClick={() => duplicateSubject(activeSubject)}>Duplicar</button><button className="ss-outline-button" onClick={() => exportSubjectCSV(activeSubject)}>Exportar CSV</button><button className="ss-outline-button" onClick={() => setSubjectEditor({ id: activeSubject.id, name: activeSubject.name, color: activeSubject.color })}>Editar matéria</button></div></div><div className="ss-workspace-stats"><div><span>Questões</span><b>{activeSubject.count}</b></div><div><span>Revisões pendentes</span><b>{activeSubject.due}</b></div><div><span>Respostas registradas</span><b>{activeSubject.answered}</b></div><div><span>Taxa de acerto</span><b>{activeSubject.accuracy === null ? "—" : activeSubject.accuracy + "%"}</b></div></div><div className="ss-subject-topics-heading"><h3 className="ss-workspace-subheading">Assuntos</h3><button className="ss-text-button" onClick={() => setTopicEditor({ subject_id: activeSubject.id, name: "" })}><RiAddLine />Novo assunto</button></div><div className="ss-topic-list">{workspaceTopics.filter(topic => topic.subject_id === activeSubject.id).map(topic => <div key={topic.id}><button type="button" onClick={() => { setSelectedSubjects([activeSubject.name]); setSelectedTopics([topic.name]); navigate("Meu dia"); }}><span>{topic.name}</span><RiArrowRightSLine /></button><button type="button" onClick={() => void removeTopic(topic)} aria-label={"Excluir assunto " + topic.name}>×</button></div>)}{!workspaceTopics.some(topic => topic.subject_id === activeSubject.id) && <p className="ss-empty-day">Nenhum assunto cadastrado nesta matéria. Crie o primeiro assunto para organizar as questões.</p>}</div><ActionButton onPress={() => { setSelectedSubjects([activeSubject.name]); setSelectedTopics([]); navigate("Meu dia"); }}>Estudar esta matéria <RiArrowRightLine /></ActionButton></section> : <div className="ss-workspace-subject-grid">{filteredSubjects.map(subject => <button type="button" className="ss-surface ss-subject-tile" key={subject.id} onClick={() => setSelectedSubjectName(subject.name)}><div className="ss-subject-tile-top"><i style={{ background: subject.color }} /><span>{subject.topics} assuntos</span><RiArrowRightSLine /></div><h3>{subject.name}</h3><p>{subject.count} questões no acervo</p><div className="ss-subject-tile-metrics"><span><b>{subject.due}</b><small>pendentes</small></span><span><b>{subject.accuracy === null ? "—" : subject.accuracy + "%"}</b><small>acertos</small></span></div><div className="ss-subject-tile-track"><i style={{ width: (subject.count ? Math.min(100, subject.answered / subject.count * 100) : 0) + "%" }} /></div></button>)}{!filteredSubjects.length && <section className="ss-surface ss-workspace-empty"><b>{dashboardLoading ? "Carregando matérias…" : "Nenhuma matéria encontrada"}</b><p>{dashboardLoading ? "Aguarde a consulta ao banco de dados." : "Cadastre uma matéria para começar a organizar seu conteúdo."}</p></section>}</div>}
  </>;

  const resetQuestionFilters = () => {
    setQuestionSearch("");
    setQuestionKindFilter("Todas");
    setQuestionSubjectFilter("Todas");
    setQuestionTopicFilter("Todos");
    setQuestionDifficultyFilter("Todas");
    setQuestionFavoriteFilter("Todas");
    setQuestionTagFilter("Todas");
    setSelectedQuestionIds(new Set());
  };
  const questionsPage = <>
    {pageHeader("ACERVO DE QUESTÕES", "Perguntas e respostas", "Consulte, filtre e organize os itens usados nas suas sessões de estudo.", <ActionButton onPress={() => openQuestionEditor()}><RiAddLine size={16} />Nova questão</ActionButton>)}
    <section className="ss-surface ss-workspace-toolbar ss-question-toolbar ss-question-filters">
      <div className="ss-search-field"><RiSearchLine /><input value={questionSearch} onChange={event => { setQuestionSearch(event.target.value); setSelectedQuestionIds(new Set()); }} placeholder="Buscar enunciado, resposta, explicação, etiqueta..." /></div>
      <div className="ss-question-filter-grid">
        <label>Matéria<select value={questionSubjectFilter} onChange={event => { setQuestionSubjectFilter(event.target.value); setQuestionTopicFilter("Todos"); setSelectedQuestionIds(new Set()); }}><option value="Todas">Todas as matérias</option>{dashboardSubjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>
        <label>Assunto<select value={questionTopicFilter} onChange={event => { setQuestionTopicFilter(event.target.value); setSelectedQuestionIds(new Set()); }}><option value="Todos">Todos os assuntos</option>{workspaceTopics.filter(topic => questionSubjectFilter === "Todas" || topic.subject_id === questionSubjectFilter).map(topic => <option key={topic.id} value={topic.id}>{topic.name}</option>)}</select></label>
        <label>Tipo<select value={questionKindFilter} onChange={event => { setQuestionKindFilter(event.target.value); setSelectedQuestionIds(new Set()); }}><option>Todas</option><option>Flashcard</option><option>Múltipla escolha</option></select></label>
        <label>Dificuldade<select value={questionDifficultyFilter} onChange={event => { setQuestionDifficultyFilter(event.target.value); setSelectedQuestionIds(new Set()); }}><option value="Todas">Todas</option>{[1,2,3].map(value => <option key={value} value={String(value)}>{value} de 3</option>)}</select></label>
        <label>Favoritas<select value={questionFavoriteFilter} onChange={event => { setQuestionFavoriteFilter(event.target.value); setSelectedQuestionIds(new Set()); }}><option>Todas</option><option>Favoritas</option><option>Não favoritas</option></select></label>
        <label>Etiqueta<select value={questionTagFilter} onChange={event => { setQuestionTagFilter(event.target.value); setSelectedQuestionIds(new Set()); }}><option value="Todas">Todas as etiquetas</option>{questionTags.map(tag => <option key={tag} value={tag}>{tag}</option>)}</select></label>
      </div>
      <div className="ss-question-filter-footer"><span>{filteredQuestionBank.length} de {workspaceQuestions.length} questões{questionFilterActive ? " · filtros ativos" : ""}</span>{questionFilterActive && <button type="button" className="ss-text-button" onClick={resetQuestionFilters}>Limpar filtros</button>}</div>
    </section>
    <section className="ss-surface ss-workspace-card">
      <div className="ss-section-heading"><div><span className="ss-overline">LISTA DE QUESTÕES</span><h3>Seu acervo</h3><p>Selecione questões para reorganizar matéria e assunto ou movê-las para a lixeira.</p></div></div>
      <div className="ss-question-bulk-toolbar">
        <label className="ss-question-select-all"><input type="checkbox" checked={allVisibleQuestionsSelected} onChange={() => toggleVisibleQuestionSelection(visibleQuestionIds)} disabled={bulkQuestionsBusy || !visibleQuestionIds.length} />Selecionar todas desta busca</label>
        <span className="ss-question-selection-count">{selectedVisibleQuestions.length} selecionada(s)</span>
        <div className="ss-question-bulk-edit">
          <label>Nova matéria<select value={bulkSubjectTarget} onChange={event => { setBulkSubjectTarget(event.target.value); setBulkTopicTarget(""); }} disabled={bulkQuestionsBusy}><option value="">Escolher matéria</option>{dashboardSubjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>
          <label>Assunto de destino<select value={bulkTopicTarget} onChange={event => setBulkTopicTarget(event.target.value)} disabled={bulkQuestionsBusy || !bulkSubjectTarget}><option value="">Sem assunto</option>{workspaceTopics.filter(topic => topic.subject_id === bulkSubjectTarget).map(topic => <option key={topic.id} value={topic.id}>{topic.name}</option>)}</select></label>
          <button type="button" className="ss-outline-button" disabled={bulkQuestionsBusy || !selectedVisibleQuestions.length || !bulkSubjectTarget} onClick={() => void applyBulkQuestionOrganization(selectedVisibleQuestions)}>{bulkQuestionsBusy ? "Aplicando…" : "Alterar matéria/assunto"}</button>
        </div>
        <button type="button" className="ss-danger-outline-button" disabled={bulkQuestionsBusy || !selectedVisibleQuestions.length} onClick={() => void deleteSelectedQuestions(selectedVisibleQuestions)}><Trash2 size={14} />{bulkQuestionsBusy ? "Aguarde…" : "Excluir selecionadas"}</button>
      </div>
      <div className="ss-question-list">{filteredQuestionBank.map(question => <article className={"ss-question-row ss-question-row-selectable" + (selectedQuestionIds.has(question.id) ? " is-selected" : "")} key={question.id}>
        <label className="ss-question-row-checkbox"><input type="checkbox" aria-label={`Selecionar questão: ${question.statement.slice(0, 70)}`} checked={selectedQuestionIds.has(question.id)} onChange={() => toggleQuestionSelection(question.id)} disabled={bulkQuestionsBusy} /></label>
        <span className="ss-question-type-icon">{question.type === "flashcard" ? <RiBookmarkLine /> : <RiFileList3Line />}</span>
        <div className="ss-question-row-copy"><b>{question.statement}</b><span>{question.subjects?.name ?? "Sem matéria"} <i>·</i> {question.topics?.name ?? "Sem assunto"}</span><small>{question.difficulty ? `Dificuldade ${question.difficulty}/3` : ""}{question.tags?.length ? " · " + question.tags.join(", ") : ""}{question.favorite ? " · Favorita" : ""}</small></div>
        <span className="ss-type-pill">{question.type === "flashcard" ? "Flashcard" : "Múltipla escolha"}</span>
        <div className="ss-question-row-actions"><button type="button" onClick={() => openQuestionEditor(question)}>Editar</button><button type="button" onClick={() => removeWorkspaceQuestion(question)}>Excluir</button></div>
      </article>)}{workspaceQuestionsLoading && <div className="ss-workspace-empty">Carregando questões…</div>}{!workspaceQuestionsLoading && !filteredQuestionBank.length && <div className="ss-workspace-empty"><b>Nenhuma questão encontrada</b><p>{workspaceQuestions.length ? "Altere os filtros ou os termos da busca." : "Importe ou cadastre questões para preencher seu acervo."}</p></div>}</div>
    </section>
  </>;

  const libraryPage = <>
    {pageHeader("ORGANIZAÇÃO", "Biblioteca", "Uma visão estruturada das matérias, assuntos e questões do seu acervo.", <ActionButton onPress={() => navigate("Matérias")}><FolderOpen size={16} />Gerenciar matérias</ActionButton>)}
    <section className="ss-surface ss-workspace-toolbar"><div className="ss-search-field"><RiSearchLine /><input value={librarySearch} onChange={event => setLibrarySearch(event.target.value)} placeholder="Buscar na biblioteca..." /></div><span className="ss-result-count">{librarySubjects.length} coleções</span></section>
    <div className="ss-library-grid">{librarySubjects.map(subject => { const record = dashboardSubjects.find(item => item.name === subject.name); return <section className="ss-surface ss-library-card" key={subject.name}><div className="ss-library-card-heading"><span className="ss-library-icon" style={{ color: subject.color, background: subject.color + "18" }}><FolderOpen size={18} /></span><div><h3>{subject.name}</h3><small>{record?.count ?? subject.count} questões</small></div><button aria-label={"Estudar " + subject.name} onClick={() => { setSelectedSubjects([subject.name]); setSelectedTopics([]); navigate("Meu dia"); }}><RiArrowRightLine /></button></div><div className="ss-library-topics">{subject.topics.map(topic => <button key={topic} onClick={() => { setSelectedSubjects([subject.name]); setSelectedTopics([topic]); navigate("Meu dia"); }}><span>{topic}</span><RiArrowRightSLine /></button>)}</div><div className="ss-library-footer"><span>{record?.topics ?? subject.topics.length} assuntos</span><span>{record?.due ?? subject.due} revisões pendentes</span></div></section>; })}{!librarySubjects.length && <section className="ss-surface ss-workspace-empty"><b>Nenhum conteúdo corresponde à busca.</b></section>}</div>
  </>;

  const importPage = <>
    {pageHeader("ENTRADA DE CONTEÚDO", "Importar questões", "Importe arquivos JSON ou CSV, confira o mapeamento, escolha o destino e confirme os registros.", <span className="ss-live-pill"><i />JSON E CSV</span>)}
    <div className="ss-import-layout">
      <section className="ss-surface ss-workspace-card">
        <span className="ss-overline">01 / SELECIONE O ARQUIVO</span><h3>Importar do NotebookLM</h3>
        <p className="ss-workspace-description">O arquivo é analisado localmente. Nada é gravado até você confirmar a importação.</p>
        <label className="ss-import-drop">
          <input type="file" accept=".json,.csv,.tsv,.txt" onChange={event => { const file = event.target.files?.[0]; if (file) void chooseImportFile(file); event.target.value = ""; }} />
          <span className="ss-import-icon"><Upload size={18} /></span><b>{importFileName || "Arraste seu arquivo ou clique para selecionar"}</b>
          <small>JSON, CSV ou TSV · até 5 MB · máximo de 5.000 registros</small><span className="ss-outline-button">Selecionar arquivo</span>
        </label>
        {importPreview?.error && <div className="ss-import-preview has-error"><b>Não foi possível analisar o arquivo</b><p>{importPreview.error}</p></div>}
        {importData && <>
          <div className="ss-import-preview"><div><b>Arquivo analisado</b><small>{importRows.length} registros encontrados · {importRows.filter(row => !row.skip && !row.errors.length).length} prontos para importar</small></div><span className="ss-live-pill"><i />PRÉ-VISUALIZAÇÃO</span></div>
          <div className="ss-import-destination">
            <label>Matéria de destino<select value={importSubject} onChange={event => { setImportSubject(event.target.value); setImportTopic(""); }}><option value="">Selecione uma matéria</option>{dashboardSubjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>
            <label>Assunto<select value={importTopic} onChange={event => setImportTopic(event.target.value)}><option value="">Sem assunto</option>{workspaceTopics.filter(topic => topic.subject_id === importSubject).map(topic => [topic.id, topic.name] as [string, string]).map(([id,name]) => <option key={id} value={id}>{name}</option>)}</select></label>
          </div>
          <details className="ss-import-mapping"><summary>Mapeamento de campos</summary><div className="ss-import-mapping-grid">{(Object.keys(FIELD_LABELS) as Field[]).map(field => <label key={field}>{FIELD_LABELS[field]}<select value={importMapping[field] ?? ""} onChange={event => { const next = { ...importMapping, [field]: event.target.value || undefined }; setImportMapping(next); rebuildImportRows(importData.records, next, importExisting, importSourceLines); }}><option value="">Não mapear</option>{fieldNames(importData.records).map(name => <option key={name} value={name}>{name}</option>)}</select></label>)}</div><p>Se alterar o mapeamento, confira novamente as duplicatas antes de importar.</p></details>
          <div className="ss-import-summary"><span>{importRows.filter(row => row.errors.length).length} com erro</span><span>{importRows.filter(row => row.duplicate).length} possíveis duplicatas</span><span>{importRows.filter(row => row.skip && !row.errors.length).length} ignoradas</span></div>
            <div className="ss-import-selection-toolbar">
              <span>{selectedImportCount} de {importRows.length} selecionada(s)</span>
              <button className="ss-outline-button" disabled={importBusy || !importRows.length} onClick={toggleAllImportRows}>{importRows.length > 0 && importRows.every(row => !row.skip) ? "Desmarcar todas" : "Selecionar todas"}</button>
              <button className="ss-outline-button" style={{ color: "var(--ss-bad)", borderColor: "var(--ss-bad)" }} disabled={importBusy || selectedImportCount === 0} onClick={deleteSelectedImportRows}><Trash2 size={14} /> Excluir selecionadas</button>
            </div>
            <div className="ss-import-rows">{importRows.map((row,index) => <article key={index} className="ss-import-row"><label className="ss-import-row-select"><input aria-label={`Selecionar registro ${index + 1}`} type="checkbox" checked={!row.skip} disabled={importBusy} onChange={event => setImportRows(current => current.map((item,i) => i === index ? { ...item, skip: !event.target.checked } : item))} /></label><div className="ss-import-row-copy"><b>{index+1}. {row.statement || "Enunciado vazio"}</b><small>{row.topic ? "Assunto: " + row.topic + " · " : ""}{row.type === "mcq" ? row.options.map(option => (option.id === row.correct_option ? "✓ " : "") + option.text).join(" · ") : row.back}</small>{row.errors.map(error => <em key={error}>{error}</em>)}{row.duplicate && <i>Possível duplicata</i>}</div></article>)}</div>
           <div className="ss-import-actions">
             <button className="ss-outline-button" disabled={importBusy} onClick={cancelImport}>Cancelar importação</button>
             <button className="ss-primary-button" disabled={importBusy || !importSubject || !importRows.some(row => !row.skip && !row.errors.length)} onClick={() => void runImport()}>{importBusy ? "Importando…" : `Importar ${importRows.filter(row => !row.skip && !row.errors.length).length} questões`}</button>
           </div>
        </>}
      </section>
      <aside className="ss-surface ss-workspace-card ss-import-guide"><span className="ss-overline">ANTES DE IMPORTAR</span><h3>Como preparar seu arquivo</h3><ol><li><b>Uma questão por registro</b><small>Informe enunciado e resposta, ou alternativas e gabarito.</small></li><li><b>Use temas como etiquetas</b><small>Campos como assunto, tema ou tags podem ser mapeados para etiquetas.</small></li><li><b>Revise duplicatas e erros</b><small>Registros inválidos ficam bloqueados até serem corrigidos no arquivo.</small></li></ol><button className="ss-outline-button" onClick={() => navigate("Matérias")}>Ver matérias de destino <RiArrowRightLine /></button></aside>
    </div>
    <section className="ss-surface ss-workspace-card ss-import-history"><div className="ss-section-heading"><div><span className="ss-overline">RASTREABILIDADE</span><h3>Histórico de importações</h3><p>Desfaça uma importação sem apagar o histórico de respostas.</p></div><span className="ss-count-bubble">{importHistory.length}</span></div>{importHistoryLoading ? <p className="ss-empty-day">Carregando histórico…</p> : importHistory.length ? <div className="ss-import-history-list">{importHistory.map(item => <article key={item.id}><div><b>{item.filename}</b><small>{new Date(item.created_at).toLocaleString("pt-BR")} · {item.imported}/{item.total} registros importados · {Array.isArray(item.errors) ? item.errors.length : 0} avisos</small></div><div className="ss-import-history-actions"><span className={item.status === "undone" ? "is-undone" : ""}>{item.status === "undone" ? "Desfeita" : "Concluída"}</span>{item.status !== "undone" && <button className="ss-outline-button" onClick={() => void undoImport(item)}>Desfazer</button>}</div></article>)}</div> : <div className="ss-workspace-empty"><b>Nenhuma importação registrada</b><p>Os arquivos importados aparecerão aqui.</p></div>}</section>
  </>;

  const trashPage = <>
    {pageHeader("MANUTENÇÃO DO ACERVO", "Lixeira", "Questões removidas ficam aqui. Você pode restaurá-las sem perder o histórico de respostas.", <span className="ss-live-pill"><i />{trashQuestions.length} ITENS</span>)}
    <section className="ss-surface ss-workspace-card"><div className="ss-section-heading"><div><span className="ss-overline">ITENS REMOVIDOS</span><h3>Questões na lixeira</h3><p>Restaurar uma questão a devolve à matéria e ao fluxo de estudo original.</p></div></div>{trashLoading ? <div className="ss-workspace-empty">Carregando lixeira…</div> : trashQuestions.length ? <div className="ss-question-list">{trashQuestions.map(question => <article className="ss-question-row" key={question.id}><span className="ss-question-type-icon"><Trash2 size={17} /></span><div className="ss-question-row-copy"><b>{question.statement}</b><span>{question.subjects?.name ?? "Sem matéria"} · {question.type === "flashcard" ? "Flashcard" : "Múltipla escolha"} · removida em {new Date(question.deleted_at).toLocaleDateString("pt-BR")}</span></div><button className="ss-outline-button" onClick={() => void restoreTrashQuestion(question)}>Restaurar</button></article>)}</div> : <div className="ss-workspace-empty"><span className="ss-workspace-empty-icon"><Trash2 size={18} /></span><b>A lixeira está vazia</b><p>Questões que você remover aparecerão aqui e poderão ser restauradas.</p></div>}</section>
  </>;

  const settingsPrefs = mergePrefs(goalPreferences);
  const settingsPage = <>
    {pageHeader("PREFERÊNCIAS DA CONTA", "Configurações", "Ajuste o agendamento FSRS e os padrões usados nas sessões de estudo.", <span className="ss-live-pill"><i />SINCRONIZADO</span>)}
    <div className="ss-settings-grid">
      <section className="ss-surface ss-workspace-card"><span className="ss-overline">01 / REPETIÇÃO ESPAÇADA</span><h3>Agendamento FSRS</h3><p className="ss-workspace-description">Esses parâmetros são aplicados quando uma resposta altera o agendamento de um cartão.</p>
        <label className="ss-setting-control"><span><b>Retenção desejada</b><strong>{Math.round(settingsPrefs.fsrs.retention * 100)}%</strong></span><input type="range" min="0.80" max="0.97" step="0.01" value={settingsPrefs.fsrs.retention} onChange={event => setGoalPreferences(current => ({ ...current, fsrs: { ...mergePrefs(current).fsrs, retention: Number(event.target.value) } }))} /><small>Uma retenção maior tende a antecipar revisões; uma menor espaça mais os cartões.</small></label>
        <label className="ss-setting-control"><span><b>Intervalo máximo</b><strong>{settingsPrefs.fsrs.maxInterval.toLocaleString("pt-BR")} dias</strong></span><input type="number" min="30" max="36500" value={settingsPrefs.fsrs.maxInterval} onChange={event => setGoalPreferences(current => ({ ...current, fsrs: { ...mergePrefs(current).fsrs, maxInterval: Math.max(30, Math.min(36500, Number(event.target.value) || 30)) } }))} /><small>Limite máximo permitido entre duas revisões.</small></label>
      </section>
      <section className="ss-surface ss-workspace-card"><span className="ss-overline">02 / SESSÕES DE ESTUDO</span><h3>Padrões de sessão</h3><p className="ss-workspace-description">Defina os valores iniciais usados ao preparar uma sessão.</p>
        <label className="ss-setting-control"><span><b>Ordem de apresentação</b></span><select value={sessionOrder} onChange={event => setSessionOrder(event.target.value)}><option>Urgência FSRS</option><option>Aleatória</option><option>Ordem de cadastro</option></select></label>
        <label className="ss-setting-control"><span><b>Limite padrão</b></span><select value={sessionLimit} onChange={event => { setSessionLimit(event.target.value); setGoalPreferences(current => ({ ...current, session_limit: event.target.value })); }}><option value="10">10 questões</option><option value="20">20 questões</option><option value="30">30 questões</option><option value="50">50 questões</option><option value="Sem limite">Sem limite</option></select></label>
        <div className="ss-setting-note"><b>Sincronização automática</b><p>As alterações de FSRS e metas são salvas nas preferências da conta. Tema e cor de destaque continuam disponíveis na barra lateral.</p></div>
      </section>
    </div>
    <section className="ss-surface ss-workspace-card ss-backup-card">
      <div className="ss-section-heading"><div><span className="ss-overline">03 / SEGURANÇA DOS DADOS</span><h3>Backup e restauração</h3><p>Exporte seu acervo completo ou restaure um arquivo de backup compatível.</p></div></div>
      <div className="ss-backup-actions">
        <div><b>Exportar backup completo</b><p>Inclui as tabelas da conta e os arquivos de mídia armazenados no Supabase.</p></div>
        <button type="button" className="ss-outline-button" onClick={() => void exportBackup()} disabled={backupBusy}>{backupBusy ? "Processando…" : "Baixar backup"}</button>
      </div>
      <div className="ss-backup-restore">
        <div><b>Restaurar a partir de um arquivo</b><p>O arquivo é validado antes de qualquer alteração. Um backup de segurança da conta atual será baixado antes da restauração.</p></div>
        <label>Modo de restauração<select value={restoreMode} onChange={event => setRestoreMode(event.target.value as "merge" | "replace")} disabled={backupBusy}><option value="merge">Mesclar — preservar registros existentes</option><option value="replace">Substituir — trocar os dados atuais</option></select></label>
        <input ref={restoreInputRef} type="file" accept=".json,application/json" hidden onChange={event => { const file = event.target.files?.[0]; if (file) void restoreBackupFromFile(file); event.target.value = ""; }} />
        <button type="button" className="ss-outline-button" onClick={() => restoreInputRef.current?.click()} disabled={backupBusy}>{backupBusy ? "Restaurando…" : "Selecionar backup para restaurar"}</button>
      </div>
      <p className="ss-backup-warning">A opção “Substituir” apaga os registros atuais da conta antes de inserir o conteúdo do arquivo. Confira o arquivo e mantenha o backup de segurança em local separado.</p>
    </section>
  </>;
  const statsPage = <>
    {pageHeader("ACOMPANHAMENTO", "Estatísticas", "Entenda sua evolução, frequência e desempenho ao longo do tempo.", <span className="ss-live-pill"><i />DADOS DA CONTA</span>)}
    {dashboardLoading ? <section className="ss-surface ss-workspace-empty">Carregando suas estatísticas…</section> : dashboardError ? <section className="ss-surface ss-workspace-empty"><b>Não foi possível carregar as estatísticas</b><p>{dashboardError}</p></section> : <><div className="ss-workspace-stats ss-stats-overview"><div><span>Taxa de acerto · 30 dias</span><b>{dashboardData?.accuracy === null ? "—" : (dashboardData?.accuracy ?? 0) + "%"}</b><small>Respostas recentes</small></div><div><span>Tempo estudado hoje</span><b>{dashboardData?.studyMinutes ?? 0} min</b><small>Sessões registradas</small></div><div><span>Respostas hoje</span><b>{dashboardData?.todayAnswered ?? 0}</b><small>Atividade diária</small></div><div><span>Sequência atual</span><b>{dashboardData?.currentStreak ?? 0} dias</b><small>Constância de estudo</small></div></div><div className="ss-workspace-grid ss-stats-grid"><section className="ss-surface ss-workspace-card"><div className="ss-section-heading"><div><span className="ss-overline">VOLUME DE ESTUDO</span><h3>Atividade nos últimos meses</h3><p>Respostas e revisões registradas.</p></div></div><div className="ss-chart-wrap"><ResponsiveContainer width="100%" height={250}><AreaChart data={chartData}><CartesianGrid stroke="var(--ss-border)" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="month" tick={{ fill: "var(--ss-muted)", fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: "var(--ss-muted)", fontSize: 10 }} axisLine={false} tickLine={false} /><RechartsTooltip /><Area type="monotone" dataKey="respostas" stroke="var(--ss-accent)" fill="var(--ss-accent-soft)" strokeWidth={2} /></AreaChart></ResponsiveContainer></div></section><section className="ss-surface ss-workspace-card"><div className="ss-section-heading"><div><span className="ss-overline">DESEMPENHO POR MATÉRIA</span><h3>Precisão por conteúdo</h3><p>Percentual calculado a partir das respostas registradas.</p></div></div>{subjectAccuracyData.length ? <ResponsiveContainer width="100%" height={250}><BarChart data={subjectAccuracyData} layout="vertical" margin={{ left: 12, right: 14 }}><CartesianGrid stroke="var(--ss-border)" strokeDasharray="3 3" horizontal={false} /><XAxis type="number" domain={[0, 100]} tick={{ fill: "var(--ss-muted)", fontSize: 10 }} /><YAxis type="category" dataKey="name" width={110} tick={{ fill: "var(--ss-muted)", fontSize: 10 }} /><RechartsTooltip /><Bar dataKey="accuracy" fill="var(--ss-accent)" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer> : <p className="ss-empty-day">Ainda não há respostas suficientes por matéria.</p>}</section></div><section className="ss-surface ss-workspace-card"><div className="ss-section-heading"><div><span className="ss-overline">VISÃO DO ACERVO</span><h3>Matérias cadastradas</h3></div></div>{dashboardSubjects.map(subject => <div className="ss-stat-subject-row" key={subject.id}><span><i style={{ background: subject.color }} /><b>{subject.name}</b></span><span>{subject.count} questões</span><span>{subject.answered} respostas</span><b>{subject.accuracy === null ? "—" : subject.accuracy + "%"}</b></div>)}</section></>}
  </>;

  const errorTopicSummary = Array.from(workspaceErrors.reduce((groups, item) => {
    const question = item.questions;
    const subject = question?.subjects?.name ?? "Sem matéria";
    const topic = question?.topics?.name ?? "Sem assunto";
    const key = (question?.subject_id ?? "none") + ":" + (question?.topic_id ?? "none");
    const group = groups.get(key) ?? { key, subject, topic, count: 0, questionIds: new Set<string>(), latest: item.answered_at };
    group.count += 1;
    group.questionIds.add(item.question_id);
    if (item.answered_at > group.latest) group.latest = item.answered_at;
    groups.set(key, group);
    return groups;
  }, new Map<string, { key: string; subject: string; topic: string; count: number; questionIds: Set<string>; latest: string }>()).values())
    .sort((a, b) => b.count - a.count || b.questionIds.size - a.questionIds.size);

  const errorsPage = <>
    {pageHeader("REVISÃO DIRECIONADA", "Caderno de erros", "Reúna os pontos que precisam de reforço e transforme dificuldades em novas revisões.", <ActionButton onPress={() => { navigate("Meu dia"); void startSession(undefined, true); }}><RiPlayFill size={16} />Revisar erros</ActionButton>)}
    <div className="ss-workspace-stats ss-error-overview"><div><span>Registros de erro</span><b>{workspaceErrors.length}</b><small>Últimos 100 registros</small></div><div><span>Assuntos afetados</span><b>{new Set(workspaceErrors.map(item => item.questions?.topics?.name ?? "Sem assunto")).size}</b><small>Temas com respostas incorretas</small></div><div><span>Último erro</span><b>{workspaceErrors[0] ? new Date(workspaceErrors[0].answered_at).toLocaleDateString("pt-BR") : "—"}</b><small>Registro mais recente</small></div></div>
    {errorTopicSummary.length > 0 && <section className="ss-surface ss-workspace-card"><div className="ss-section-heading"><div><span className="ss-overline">MAPA DE DIFICULDADES</span><h3>Erros por assunto</h3><p>Temas com mais ocorrências entre os últimos 100 erros registrados.</p></div></div><div className="ss-workspace-stats ss-error-overview">{errorTopicSummary.slice(0, 6).map(group => <div key={group.key}><span>{group.subject}</span><b>{group.count}</b><small>{group.topic} · {group.questionIds.size} questão(ões) distintas</small></div>)}</div></section>}
    <section className="ss-surface ss-workspace-card"><div className="ss-section-heading"><div><span className="ss-overline">PONTOS DE ATENÇÃO</span><h3>Questões respondidas incorretamente</h3><p>Os registros são agrupados pelos assuntos vinculados às questões.</p></div></div>{workspaceErrorsLoading ? <div className="ss-workspace-empty">Carregando histórico de erros…</div> : workspaceErrors.length ? <div className="ss-question-list">{workspaceErrors.map((item,index) => <article className="ss-question-row" key={item.question_id + "-" + index}><span className="ss-question-type-icon"><Flag size={17} /></span><div className="ss-question-row-copy"><b>{item.questions?.statement ?? "Questão indisponível"}</b><span>{item.questions?.subjects?.name ?? "Sem matéria"} <i>·</i> {item.questions?.topics?.name ?? "Sem assunto"}</span></div><span className="ss-type-pill">{new Date(item.answered_at).toLocaleDateString("pt-BR")}</span></article>)}</div> : <div className="ss-workspace-empty"><span className="ss-workspace-empty-icon"><Flag size={18} /></span><b>Nenhum erro registrado</b><p>Quando você errar uma questão em uma sessão ou simulado, ela aparecerá aqui para orientar sua revisão.</p><ActionButton onPress={() => navigate("Meu dia")}>Começar a estudar <RiArrowRightLine /></ActionButton></div>}</section>
  </>;

  const goalsPage = <>
    {pageHeader("ROTINA E CONSISTÊNCIA", "Metas de estudo", "Defina objetivos realistas e acompanhe seu ritmo sem perder a regularidade.", <span className="ss-live-pill"><i />METAS PESSOAIS</span>)}
    <div className="ss-workspace-grid ss-goals-grid"><section className="ss-surface ss-workspace-card"><div className="ss-section-heading"><div><span className="ss-overline">OBJETIVO DIÁRIO</span><h3>Questões por dia</h3><p>Ajuste o volume que deseja alcançar diariamente.</p></div></div><div className="ss-goal-editor"><b>{dailyGoal}</b><span>respostas por dia</span><div className="ss-goal-editor-controls"><button onClick={() => setDailyGoal(value => Math.max(5, value - 5))}>−</button><input type="range" min="5" max="100" step="5" value={dailyGoal} onChange={event => setDailyGoal(Number(event.target.value))} /><button onClick={() => setDailyGoal(value => Math.min(100, value + 5))}>+</button></div><div className="ss-goal-progress"><span>Progresso de hoje</span><b>{todayAnswered} / {dailyGoal}</b><i><span style={{ width: Math.min(100, todayAnswered / Math.max(1, dailyGoal) * 100) + "%" }} /></i></div></div></section><section className="ss-surface ss-workspace-card"><div className="ss-section-heading"><div><span className="ss-overline">OBJETIVO SEMANAL</span><h3>Questões por semana</h3><p>Distribua o esforço ao longo dos dias.</p></div></div><div className="ss-goal-editor"><b>{weeklyGoal}</b><span>respostas por semana</span><div className="ss-goal-editor-controls"><button onClick={() => setWeeklyTarget(weeklyGoal - 10)}>−</button><input type="range" min="20" max="500" step="10" value={weeklyGoal} onChange={event => setWeeklyTarget(Number(event.target.value))} /><button onClick={() => setWeeklyTarget(weeklyGoal + 10)}>+</button></div><div className="ss-goal-progress"><span>Meta semanal</span><b>{weeklyAnswered} / {weeklyGoal}</b><i><span style={{ width: weeklyProgress + "%" }} /></i></div></div></section></div>
    <section className="ss-surface ss-workspace-card"><div className="ss-section-heading"><div><span className="ss-overline">SUGESTÃO DE ROTINA</span><h3>Distribuição da meta</h3><p>Exemplo de divisão da meta semanal configurada.</p></div></div><div className="ss-goal-week">{["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((day, index) => <div key={day}><span>{day}</span><b>{Math.round(weeklyGoal * (index < 5 ? 0.16 : 0.1))}</b><small>questões</small></div>)}</div></section>
    <div className="ss-workspace-footer-note"><CircleHelp size={16} />As metas diária e semanal são sincronizadas nas preferências da sua conta. O progresso semanal considera as respostas registradas nos últimos sete dias.</div>
  </>;


  return <ConfigProvider theme={{ token: { colorPrimary: accentOptions.find(option => option.id === accent)?.color ?? "#c2410c", colorInfo: accentOptions.find(option => option.id === accent)?.color ?? "#c2410c" } }}><div className={"ss-app " + (page === "Painel" ? "ss-dashboard-page" : "")} data-theme={theme} data-accent={accent}>
    {sidebar}
    {mobileOpen && <button type="button" className="ss-scrim is-visible" aria-label="Fechar menu" onClick={() => setMobileOpen(false)} />}
    <main className="ss-main">
      <header className="ss-topbar"><button className="ss-mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Abrir navegação"><RiMenuLine /></button><div className="ss-breadcrumb"><span>STUDY SYSTEM</span><RiArrowRightSLine /><b>{pageTitle}</b></div><div className="ss-topbar-actions"><button className="ss-search-trigger" onClick={() => setSearchOpen(true)}><RiSearchLine size={16} /><span>Buscar em tudo</span><kbd>Ctrl K</kbd></button><IconButton label="Notificações" onPress={() => notify("Você está em dia com as notificações.")}><RiNotification3Line size={18} /></IconButton><button type="button" className="ss-theme-toggle" role="switch" aria-checked={theme === "dark"} aria-label={theme === "light" ? "Ativar tema escuro" : "Ativar tema claro"} title={theme === "light" ? "Ativar tema escuro" : "Ativar tema claro"} onClick={() => setTheme(current => current === "light" ? "dark" : "light")}><span className="ss-theme-track" aria-hidden="true"><Sun className="ss-theme-sun" size={13} /><Moon className="ss-theme-moon" size={13} /><span className="ss-theme-thumb" /></span></button></div></header>
      <div className="ss-page-wrap">
        {page === "Painel" && dashboard}
        {page === "Meu dia" && studyPage}
        {page === "Simulados" && examsPage}
        {page === "Calendário" && calendarPage}
        {page === "Matérias" && subjectsPage}
        {page === "Questões" && questionsPage}
        {page === "Biblioteca" && libraryPage}
        {page === "Importar" && importPage}
        {page === "Estatísticas" && statsPage}
        {page === "Caderno de erros" && errorsPage}
        {page === "Metas" && goalsPage}
        {page === "Lixeira" && trashPage}
        {page === "Configurações" && settingsPage}
      </div>
    </main>
    {searchOpen && <div className="ss-overlay" onMouseDown={() => { setSearchOpen(false); setSearchQuery(""); }}><section className="ss-command" onMouseDown={event => event.stopPropagation()}><div className="ss-command-input"><RiSearchLine /><input autoFocus value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="Buscar matérias, assuntos, questões e eventos..." /><kbd>ESC</kbd><button onClick={() => { setSearchOpen(false); setSearchQuery(""); }}><RiCloseLine /></button></div>
      {!searchTerm ? <><span className="ss-command-label">NAVEGAR</span>{matchingPages.map(item => { const ItemIcon = item.icon; return <button className="ss-command-item" key={item.name} onClick={() => { navigate(item.name); setSearchOpen(false); setSearchQuery(""); }}><ItemIcon /><span>{item.name}</span><RiArrowRightSLine /></button>; })}<div className="ss-command-foot">Digite para pesquisar no conteúdo da sua biblioteca.</div></> : <>
        {matchingPages.length > 0 && <><span className="ss-command-label">TELAS</span>{matchingPages.map(item => { const ItemIcon = item.icon; return <button className="ss-command-item" key={item.name} onClick={() => { navigate(item.name); setSearchOpen(false); setSearchQuery(""); }}><ItemIcon /><span>{item.name}</span><RiArrowRightSLine /></button>; })}</>}
        {matchingSubjects.length > 0 && <><span className="ss-command-label">MATÉRIAS</span>{matchingSubjects.map(subject => <button className="ss-command-item" key={subject.id} onClick={() => { setSelectedSubjectName(subject.name); setSubjectSearch(""); navigate("Matérias"); setSearchOpen(false); setSearchQuery(""); }}><FolderOpen size={16} /><span>{subject.name}</span><RiArrowRightSLine /></button>)}</>}
        {matchingTopics.length > 0 && <><span className="ss-command-label">ASSUNTOS</span>{matchingTopics.map(topic => { const subject = dashboardSubjects.find(item => item.id === topic.subject_id); return <button className="ss-command-item" key={topic.id} onClick={() => { if (subject) setSelectedSubjects([subject.name]); setSelectedTopics([topic.name]); setBuilderTab("Assuntos"); navigate("Meu dia"); setSearchOpen(false); setSearchQuery(""); }}><BookOpen size={16} /><span>{topic.name}<small>{subject?.name ?? "Sem matéria"}</small></span><RiArrowRightSLine /></button>; })}</>}
        {matchingQuestions.length > 0 && <><span className="ss-command-label">QUESTÕES</span>{matchingQuestions.map(question => <button className="ss-command-item" key={question.id} onClick={() => { setQuestionSearch(question.statement); setQuestionKindFilter("Todas"); setQuestionSubjectFilter("Todas"); setQuestionTopicFilter("Todos"); setQuestionDifficultyFilter("Todas"); setQuestionFavoriteFilter("Todas"); setQuestionTagFilter("Todas"); navigate("Questões"); setSearchOpen(false); setSearchQuery(""); }}><RiFileList3Line /><span>{question.statement}<small>{question.subjects?.name ?? "Sem matéria"} · {question.topics?.name ?? "Sem assunto"}</small></span><RiArrowRightSLine /></button>)}</>}
        {matchingEvents.length > 0 && <><span className="ss-command-label">EVENTOS</span>{matchingEvents.map(event => <button className="ss-command-item" key={event.id} onClick={() => { setAgendaDate(event.date); setSelectedDay(Number(event.date.slice(8, 10))); navigate("Calendário"); setSearchOpen(false); setSearchQuery(""); }}><CalendarDays size={16} /><span>{event.title}<small>{new Date(event.date + "T12:00:00").toLocaleDateString("pt-BR")} · {event.type}</small></span><RiArrowRightSLine /></button>)}</>}
        {!hasGlobalSearchResults && <div className="ss-command-foot">Nenhum resultado encontrado para “{searchQuery.trim()}”.</div>}
        <div className="ss-command-foot">Mostrando resultados do conteúdo já carregado na sua conta.</div>
      </>}
    </section></div>}{eventOpen && <div className="ss-overlay" onMouseDown={closeEventDialog}><section className="ss-event-dialog" onMouseDown={event => event.stopPropagation()}><div className="ss-dialog-heading"><div><span className="ss-overline">AGENDA PESSOAL</span><h3>{editingEventId ? "Editar compromisso" : "Novo compromisso"}</h3></div><button type="button" onClick={closeEventDialog} aria-label="Fechar"><RiCloseLine /></button></div><label>Título do evento<input value={eventTitle} onChange={event => setEventTitle(event.target.value)} placeholder="Ex.: Revisar metabolismo energético" /></label><div className="ss-event-fields"><label>Data<input type="date" value={eventDate} onChange={event => setEventDate(event.target.value)} /></label><label>Horário<input type="time" value={eventTime} onChange={event => setEventTime(event.target.value)} /></label><label>Tipo<select value={eventType} onChange={event => setEventType(event.target.value)}><option>Estudo</option><option>Revisão</option><option>Prova</option><option>Leitura</option></select></label></div><div className="ss-dialog-actions"><button className="ss-outline-button" onClick={closeEventDialog} disabled={eventSaving}>Cancelar</button><ActionButton onPress={() => void saveCalendarEvent()} disabled={eventSaving}>{eventSaving ? "Salvando…" : editingEventId ? "Salvar alterações" : "Salvar evento"}</ActionButton></div></section></div>}
    {session && <div className="ss-session-overlay"><section className="ss-session-shell"><header className="ss-session-header"><div><span className="ss-overline">SESSÃO DE ESTUDO · FSRS</span><b>{activeQuestion.subject}</b><small>{activeQuestion.topic}</small></div><div className="ss-session-progress"><span>{sessionIndex + 1} / {sessionQuestions.length}</span><Progress percent={(sessionIndex + 1) / sessionQuestions.length * 100} showInfo={false} strokeColor="var(--ss-accent)" /></div><button onClick={() => void closeStudySession()} aria-label="Fechar sessão"><RiCloseLine /></button></header><div className="ss-session-content"><div className="ss-session-meta"><span>{activeQuestion.kind}</span><span><RiTimeLine /> Estimativa: 1 min</span></div>{activeQuestion.kind === "Flashcard" ? <><div className="ss-flashcard"><span className="ss-overline">PERGUNTA</span><h2>{activeQuestion.front}</h2>{revealed && <div className="ss-flash-answer"><span className="ss-overline">RESPOSTA</span><p>{activeQuestion.back}</p></div>}</div><div className="ss-session-actions">{!revealed ? <ActionButton onPress={() => setRevealed(true)}><RiEyeLine />Revelar resposta <kbd>Espaço</kbd></ActionButton> : <div className="ss-rating-actions">{["Errei","Difícil","Bom","Fácil"].map((rating, index) => <button key={rating} className={"ss-rating rating-" + index} onClick={() => nextSessionQuestion(rating)}>{rating}</button>)}</div>}</div></> : <><div className="ss-question-card"><span className="ss-overline">RESPONDA ANTES DE CONFIRMAR</span><h2>{activeQuestion.prompt}</h2><div className="ss-session-options">{activeQuestion.options?.map((option, index) => <button key={option} disabled={confirmed} className={(selectedAnswer === index ? "is-selected " : "") + (confirmed && index === activeQuestion.answer ? "is-correct " : "") + (confirmed && selectedAnswer === index && selectedAnswer !== activeQuestion.answer ? "is-wrong" : "")} onClick={() => setSelectedAnswer(index)}><b>{String.fromCharCode(65 + index)}</b><span>{option}</span>{confirmed && index === activeQuestion.answer && <RiCheckLine />}</button>)}</div>{confirmed && <div className="ss-explanation"><b>{selectedAnswer === activeQuestion.answer ? "Resposta correta" : "Vamos revisar esse ponto"}</b><p>{activeQuestion.explanation}</p></div>}</div><div className="ss-session-actions">{!confirmed ? <ActionButton disabled={selectedAnswer === null} onPress={() => setConfirmed(true)}>Confirmar resposta <kbd>Enter</kbd></ActionButton> : <div className="ss-rating-actions">{["Errei","Difícil","Bom","Fácil"].map((rating, index) => <button key={rating} className={"ss-rating rating-" + index} onClick={() => nextSessionQuestion(rating)}>{rating}</button>)}</div>}</div></>}</div><footer className="ss-session-footer"><span>Atalhos: <kbd>1–4</kbd> selecionar · <kbd>Enter</kbd> confirmar · <kbd>Esc</kbd> sair</span><span>Respostas salvas automaticamente</span></footer></section></div>}
    {subjectEditor && <div className="ss-overlay" onMouseDown={() => !subjectSaving && setSubjectEditor(null)}><section className="ss-event-dialog" onMouseDown={event => event.stopPropagation()}><div className="ss-dialog-heading"><div><span className="ss-overline">ORGANIZAÇÃO DO ACERVO</span><h3>{subjectEditor.id ? "Editar matéria" : "Nova matéria"}</h3></div><button type="button" onClick={() => setSubjectEditor(null)}><RiCloseLine /></button></div><label>Nome da matéria<input autoFocus value={subjectEditor.name} onChange={event => setSubjectEditor(current => current && ({ ...current, name: event.target.value }))} placeholder="Ex.: Nutrição Clínica" /></label><label>Cor de identificação<input type="color" value={subjectEditor.color} onChange={event => setSubjectEditor(current => current && ({ ...current, color: event.target.value }))} /></label><div className="ss-dialog-actions"><button className="ss-outline-button" onClick={() => setSubjectEditor(null)} disabled={subjectSaving}>Cancelar</button><ActionButton onPress={() => void saveSubject()} disabled={subjectSaving}>{subjectSaving ? "Salvando…" : "Salvar matéria"}</ActionButton></div></section></div>}
    {topicEditor && <div className="ss-overlay" onMouseDown={() => !topicSaving && setTopicEditor(null)}><section className="ss-event-dialog" onMouseDown={event => event.stopPropagation()}><div className="ss-dialog-heading"><div><span className="ss-overline">ORGANIZAÇÃO DO CONTEÚDO</span><h3>Novo assunto</h3></div><button type="button" onClick={() => setTopicEditor(null)}><RiCloseLine /></button></div><label>Nome do assunto<input autoFocus value={topicEditor.name} onChange={event => setTopicEditor(current => current && ({ ...current, name: event.target.value }))} placeholder="Ex.: Avaliação antropométrica" /></label><div className="ss-dialog-actions"><button className="ss-outline-button" onClick={() => setTopicEditor(null)} disabled={topicSaving}>Cancelar</button><ActionButton onPress={() => void saveTopic()} disabled={topicSaving}>{topicSaving ? "Salvando…" : "Salvar assunto"}</ActionButton></div></section></div>}
    {questionEditor && <div className="ss-overlay" onMouseDown={() => !questionSaving && setQuestionEditor(null)}><section className="ss-event-dialog ss-question-editor-dialog" onMouseDown={event => event.stopPropagation()}><div className="ss-dialog-heading"><div><span className="ss-overline">ACERVO PESSOAL</span><h3>{questionEditor.id ? "Editar questão" : "Nova questão"}</h3></div><button type="button" onClick={() => setQuestionEditor(null)} aria-label="Fechar"><RiCloseLine /></button></div><div className="ss-question-editor-fields">
      <label>Tipo<select value={questionEditor.type} onChange={event => setQuestionEditor(current => current && ({ ...current, type: event.target.value as QuestionDraft["type"] }))}><option value="mcq">Múltipla escolha</option><option value="flashcard">Flashcard</option></select></label>
      <label>Matéria<select value={questionEditor.subject_id} onChange={event => setQuestionEditor(current => current && ({ ...current, subject_id: event.target.value, topic_id: "" }))}><option value="">Selecione</option>{dashboardSubjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>
      <label>Assunto<select value={questionEditor.topic_id} onChange={event => setQuestionEditor(current => current && ({ ...current, topic_id: event.target.value }))}><option value="">Sem assunto</option>{workspaceTopics.filter(topic => topic.subject_id === questionEditor.subject_id).map(topic => [topic.id, topic.name] as [string, string]).map(([id,name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label className="ss-question-editor-wide">Enunciado / frente<textarea rows={4} value={questionEditor.statement} onChange={event => setQuestionEditor(current => current && ({ ...current, statement: event.target.value }))} /></label>
      {questionEditor.type === "flashcard" ? <label className="ss-question-editor-wide">Resposta / verso<textarea rows={3} value={questionEditor.back} onChange={event => setQuestionEditor(current => current && ({ ...current, back: event.target.value }))} /></label> : <div className="ss-question-editor-wide"><span className="ss-question-editor-label">Alternativas · selecione a correta</span>{questionEditor.options.map((option,index) => <div className="ss-question-option-edit" key={index}><input type="radio" name="correct-option" checked={questionEditor.correctIndex === index} onChange={() => setQuestionEditor(current => current && ({ ...current, correctIndex: index }))} /><input value={option} placeholder={`Alternativa ${String.fromCharCode(65+index)}`} onChange={event => setQuestionEditor(current => current && ({ ...current, options: current.options.map((value,i) => i === index ? event.target.value : value) }))} /></div>)}<button type="button" className="ss-text-button" disabled={questionEditor.options.length >= 10} onClick={() => setQuestionEditor(current => current && ({ ...current, options: [...current.options, ""] }))}>+ Adicionar alternativa</button></div>}
      <label className="ss-question-editor-wide">Explicação<textarea rows={3} value={questionEditor.explanation} onChange={event => setQuestionEditor(current => current && ({ ...current, explanation: event.target.value }))} /></label>
      <label>Etiquetas (separadas por vírgula)<input value={questionEditor.tags} onChange={event => setQuestionEditor(current => current && ({ ...current, tags: event.target.value }))} /></label>
      <label>Dificuldade<select value={questionEditor.difficulty} onChange={event => setQuestionEditor(current => current && ({ ...current, difficulty: Number(event.target.value) }))}><option value={1}>Fácil</option><option value={2}>Média</option><option value={3}>Difícil</option></select></label>
    </div><div className="ss-dialog-actions"><button type="button" className="ss-outline-button" disabled={questionSaving} onClick={() => setQuestionEditor(null)}>Cancelar</button><ActionButton disabled={questionSaving} onPress={() => void saveWorkspaceQuestion()}>{questionSaving ? "Salvando…" : "Salvar questão"}</ActionButton></div></section></div>}
    {accentPickerOpen && createPortal(
      <div ref={accentPopupRef} className="ss-accent-options" role="group" aria-label="Escolher cor de destaque" style={{ top: accentPopupPosition.top, left: accentPopupPosition.left, visibility: accentPopupPosition.top ? "visible" : "hidden" }}>
        <span className="ss-accent-options-label">Cor de destaque</span>
        <div className="ss-accent-options-swatches">
          {centeredAccentOptions.map(option => <button key={option.id} type="button" className={"ss-accent-swatch" + (accent === option.id ? " is-active" : "")} style={{ "--swatch-color": option.color } as CSSProperties} onClick={() => setAccent(option.id)} aria-label={`Usar cor ${option.label}`} aria-pressed={accent === option.id} title={option.label}><span /></button>)}
        </div>
      </div>,
      document.querySelector(".ss-app") ?? document.body,
    )}
    {toast && <div className="ss-toast" role="status"><RiCheckDoubleLine />{toast}</div>}
  </div></ConfigProvider>;
}
export default App;
