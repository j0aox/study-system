import { useState } from "react";
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen,
  CalendarDays, Check, ChevronDown, CircleHelp, Clock3, Command,
  Flame, GraduationCap, LayoutDashboard, Library, Menu, MoreHorizontal,
  Plus, Search, Settings2, Sparkles, Target, TrendingUp, X,
} from "lucide-react";

type ThemeName = "lavanda" | "petroleo" | "orquidea" | "ardosia";

const navigation = [
  { label: "Visão geral", icon: LayoutDashboard, active: true },
  { label: "Meu dia", icon: CalendarDays },
  { label: "Estudar", icon: BookOpen },
  { label: "Simulados", icon: GraduationCap },
  { label: "Questões", icon: CircleHelp },
  { label: "Cadernos", icon: Library },
];

const secondaryNavigation = [
  { label: "Estatísticas", icon: Activity },
  { label: "Configurações", icon: Settings2 },
];

function App() {
  const [theme, setTheme] = useState<ThemeName>("lavanda");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="app-shell" data-theme={theme}>
      {sidebarOpen && <button className="sidebar-scrim" aria-label="Fechar menu" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><BookOpen size={19} strokeWidth={2.2} /></div>
          <span>study<span className="brand-light">system</span></span>
          <button className="icon-button sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Fechar menu"><X size={18} /></button>
        </div>

        <button className="workspace-switch">
          <div className="workspace-avatar">S</div>
          <div className="workspace-copy"><strong>Meu espaço</strong><span>Área pessoal</span></div>
          <ChevronDown size={15} />
        </button>

        <div className="nav-caption">ESPAÇO DE ESTUDO</div>
        <nav className="nav-list" aria-label="Navegação principal">
          {navigation.map(({ label, icon: Icon, active }) => (
            <button key={label} className={`nav-item ${active ? "nav-active" : ""}`}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
              {label === "Estudar" && <span className="nav-count">12</span>}
            </button>
          ))}
        </nav>

        <div className="nav-caption nav-caption-spaced">ACOMPANHAMENTO</div>
        <nav className="nav-list" aria-label="Acompanhamento">
          {secondaryNavigation.map(({ label, icon: Icon }) => (
            <button key={label} className="nav-item"><Icon size={18} strokeWidth={1.8} /><span>{label}</span></button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="streak-card">
            <div className="streak-icon"><Flame size={17} /></div>
            <div><strong>7 dias seguidos</strong><span>Continue nesse ritmo!</span></div>
          </div>
          <button className="profile-row">
            <div className="profile-avatar">JA</div>
            <div className="profile-copy"><strong>Meu perfil</strong><span>Plano pessoal</span></div>
            <MoreHorizontal size={18} />
          </button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Abrir menu"><Menu size={20} /></button>
          <div className="breadcrumbs"><span>Espaço de estudo</span><span className="crumb-separator">/</span><strong>Visão geral</strong></div>
          <div className="topbar-actions">
            <button className="search-trigger"><Search size={16} /><span>Buscar</span><kbd><Command size={10} /> K</kbd></button>
            <button className="icon-button help-button" aria-label="Ajuda"><CircleHelp size={18} /></button>
            <div className="topbar-avatar">JA</div>
          </div>
        </header>

        <div className="page-wrap">
          <section className="welcome-row">
            <div>
              <div className="eyebrow"><Sparkles size={13} /> QUINTA-FEIRA, 25 DE DEZEMBRO</div>
              <h1>Bom dia! <span>Vamos avançar?</span></h1>
              <p>Um pouco de consistência hoje faz diferença amanhã.</p>
            </div>
            <button className="primary-button"><Plus size={17} /> Nova sessão</button>
          </section>

          <section className="focus-banner">
            <div className="focus-copy">
              <div className="focus-label"><Target size={14} /> SUA META DE HOJE</div>
              <h2>Você está no caminho certo.</h2>
              <p>Complete mais uma sessão para alcançar sua meta diária.</p>
              <div className="progress-line"><span style={{ width: "65%" }} /></div>
              <div className="progress-meta"><strong>65% concluído</strong><span>39 de 60 minutos</span></div>
            </div>
            <div className="focus-illustration" aria-hidden="true">
              <div className="orbit orbit-one" /><div className="orbit orbit-two" />
              <div className="focus-book"><BookOpen size={42} strokeWidth={1.35} /></div>
              <span className="sparkle sparkle-a">✳</span><span className="sparkle sparkle-b">✦</span>
            </div>
            <button className="focus-link">Continuar estudando <ArrowRight size={16} /></button>
          </section>

          <section className="metrics-grid" aria-label="Resumo de desempenho">
            <article className="metric-card">
              <div className="metric-top"><span>Tempo de estudo</span><div className="metric-icon purple"><Clock3 size={17} /></div></div>
              <div className="metric-value">2h 45m</div>
              <div className="metric-foot"><span className="trend-positive"><ArrowUpRight size={14} /> 12%</span><span>em relação à semana passada</span></div>
            </article>
            <article className="metric-card">
              <div className="metric-top"><span>Questões respondidas</span><div className="metric-icon blue"><CircleHelp size={17} /></div></div>
              <div className="metric-value">48</div>
              <div className="metric-foot"><span className="trend-positive"><ArrowUpRight size={14} /> 8%</span><span>em relação à semana passada</span></div>
            </article>
            <article className="metric-card">
              <div className="metric-top"><span>Taxa de acertos</span><div className="metric-icon green"><Target size={17} /></div></div>
              <div className="metric-value">82<span className="metric-unit">%</span></div>
              <div className="metric-foot"><span className="trend-positive"><ArrowUpRight size={14} /> 4%</span><span>em relação à semana passada</span></div>
            </article>
            <article className="metric-card">
              <div className="metric-top"><span>Sequência atual</span><div className="metric-icon orange"><Flame size={17} /></div></div>
              <div className="metric-value">7 <span className="metric-unit">dias</span></div>
              <div className="metric-foot"><span className="trend-neutral"><ArrowDownRight size={14} /> Melhor: 12 dias</span></div>
            </article>
          </section>

          <div className="content-grid">
            <section className="panel weekly-panel">
              <div className="panel-heading">
                <div><h3>Ritmo de estudos</h3><p>Acompanhe sua evolução durante a semana.</p></div>
                <button className="select-button">Esta semana <ChevronDown size={14} /></button>
              </div>
              <div className="chart-summary"><strong>12h 35m</strong><span className="trend-positive"><TrendingUp size={14} /> +18,4%</span><span className="summary-caption">tempo total de estudo</span></div>
              <div className="week-chart">
                {([["SEG",58],["TER",82],["QUA",42],["QUI",68],["SEX",0],["SÁB",0],["DOM",0]] as const).map(([day, height]) => (
                  <div className="chart-column" key={day}>
                    <div className="bar-track"><div className={`bar-fill ${day === "QUI" ? "bar-current" : ""}`} style={{ height: `${height}%` }} /></div>
                    <span className={day === "QUI" ? "day-current" : ""}>{day}</span>
                  </div>
                ))}
              </div>
              <div className="chart-footnote"><span className="chart-dot" /> Minutos estudados por dia</div>
            </section>

            <section className="panel sessions-panel">
              <div className="panel-heading">
                <div><h3>Continue de onde parou</h3><p>Retome seus estudos recentes.</p></div>
                <button className="text-link">Ver todos <ArrowRight size={14} /></button>
              </div>
              <div className="recent-list">
                <article className="recent-item">
                  <div className="subject-icon subject-lilac"><BookOpen size={19} /></div>
                  <div className="recent-copy"><strong>Nutrição Clínica</strong><span>Dietoterapia · 24 questões</span><div className="mini-progress"><span style={{ width: "72%" }} /></div></div>
                  <button className="resume-button" aria-label="Retomar Nutrição Clínica"><ArrowRight size={17} /></button>
                </article>
                <article className="recent-item">
                  <div className="subject-icon subject-blue"><Activity size={19} /></div>
                  <div className="recent-copy"><strong>Bioquímica</strong><span>Metabolismo · 18 questões</span><div className="mini-progress"><span style={{ width: "38%" }} /></div></div>
                  <button className="resume-button" aria-label="Retomar Bioquímica"><ArrowRight size={17} /></button>
                </article>
                <article className="recent-item">
                  <div className="subject-icon subject-peach"><GraduationCap size={19} /></div>
                  <div className="recent-copy"><strong>Avaliação Nutricional</strong><span>Antropometria · 32 questões</span><div className="mini-progress"><span style={{ width: "54%" }} /></div></div>
                  <button className="resume-button" aria-label="Retomar Avaliação Nutricional"><ArrowRight size={17} /></button>
                </article>
              </div>
            </section>
          </div>

          <section className="bottom-grid">
            <div className="panel agenda-panel">
              <div className="panel-heading"><div><h3>Próximas atividades</h3><p>Seu planejamento para os próximos dias.</p></div><button className="text-link">Abrir agenda <ArrowRight size={14} /></button></div>
              <div className="agenda-row"><div className="agenda-date"><strong>26</strong><span>DEZ</span></div><div className="agenda-info"><strong>Revisão de micronutrientes</strong><span><Clock3 size={13} /> 09:00 · 40 minutos</span></div><span className="agenda-tag">Revisão</span></div>
              <div className="agenda-row"><div className="agenda-date"><strong>27</strong><span>DEZ</span></div><div className="agenda-info"><strong>Simulado de Nutrição Clínica</strong><span><Clock3 size={13} /> 14:00 · 60 minutos</span></div><span className="agenda-tag agenda-tag-blue">Simulado</span></div>
            </div>
            <div className="panel theme-panel">
              <div className="panel-heading"><div><h3>Aparência</h3><p>Escolha um dos quatro temas.</p></div></div>
              <div className="theme-options">
                {([
                  ["lavanda","Lavanda","#934AC5","#F8F5FA"],
                  ["petroleo","Petróleo","#6E9695","#141D20"],
                  ["orquidea","Orquídea","#C99EAC","#F7F3F1"],
                  ["ardosia","Ardósia","#8295B2","#171B25"],
                ] as [ThemeName,string,string,string][]).map(([key,label,accent,bg]) => (
                  <button key={key} className={`theme-option ${theme === key ? "theme-selected" : ""}`} onClick={() => setTheme(key)} aria-label={`Ativar tema ${label}`} title={label}>
                    <span className="theme-swatch" style={{ background: bg, borderColor: accent }}><i style={{ background: accent }} /></span>
                    <span>{label}</span>{theme === key && <Check size={13} />}
                  </button>
                ))}
              </div>
            </div>
          </section>
          <footer className="page-footer"><span>Study System <span className="footer-separator">·</span> Seu espaço de aprendizagem</span><span>Feito para manter o foco.</span></footer>
        </div>
      </main>
    </div>
  );
}

export default App;
