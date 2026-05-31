
import React from 'react';
import { BrowserRouter, Navigate, Routes, Route, NavLink, useLocation, Outlet } from 'react-router-dom';
import { HomePage } from './pages/HomePage';
import { WorklistPage } from './pages/WorklistPage';
import { CasePage } from './pages/CasePage';
import { Icon, type IconName } from './components/common/Icon';
import { bus } from './lib/events';
import { exportJSON, exportMarkdown, exportWordFromHtml, printHtml } from './lib/export';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CaseMetadataProvider, useCaseMetadata } from './lib/caseMetadata';
import { perioperativePatients } from './lib/perioperativeData';

type RouteMeta = {
  navLabel: string;
  title: string;
  subtitle: string;
  badge: string;
};

const ROUTE_META: Record<'home' | 'worklist' | 'case' | 'fallback', RouteMeta> = {
  home: {
    navLabel: '首页',
    title: '围手术期管理首页',
    subtitle: '汇总待评估 4 级手术患者、高风险预警和术前术中术后的运行状态。',
    badge: '系统总览',
  },
  worklist: {
    navLabel: '患者列表',
    title: '4 级手术患者列表',
    subtitle: '承接东软系统同步的待评估人员，展示患者、术式、阶段和风险等级。',
    badge: '待评估列表',
  },
  case: {
    navLabel: '业务流',
    title: '术前 - 术中 - 术后业务流',
    subtitle: '按单个患者展示围手术期三阶段管理链路和对应建议。',
    badge: '业务流',
  },
  fallback: {
    navLabel: '系统总览',
    title: '围手术期手术风险评估系统',
    subtitle: '面向院领导、信息科和客户演示的一体化围手术期风险管理平台。',
    badge: '系统总览',
  },
};

const getRouteMeta = (pathname: string): RouteMeta => {
  if (pathname.startsWith('/home')) return ROUTE_META.home;
  if (pathname.startsWith('/worklist')) return ROUTE_META.worklist;
  if (pathname.startsWith('/case')) return ROUTE_META.case;
  return ROUTE_META.fallback;
};


const App: React.FC = () => {
  const [isLoggedIn, setIsLoggedIn] = React.useState(false);

  return (
    <ErrorBoundary
      level="global"
      onError={(error, errorInfo) => {
        // TODO: 在生产环境中上报到错误监控服务
        console.error('Global error:', error, errorInfo);
      }}
    >
      {!isLoggedIn ? (
        <LoginPage onLogin={() => setIsLoggedIn(true)} />
      ) : (
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
      )}
    </ErrorBoundary>
  );
};

const LoginPage: React.FC<{ onLogin: () => void }> = ({ onLogin }) => {
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onLogin();
  };

  return (
    <div
      className="min-h-screen bg-slate-100 px-5 py-6 text-slate-900 sm:px-8"
      style={{ minHeight: 'var(--app-height, 100vh)' }}
    >
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-6xl items-center justify-center">
        <div className="grid w-full overflow-hidden rounded-lg border border-slate-200 bg-white lg:grid-cols-[1.15fr_0.85fr]">
          <section className="bg-white px-8 py-10 sm:px-12 lg:py-16">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-md border border-slate-200 bg-white">
                <img src="/logo.png" alt="邯郸市第一医院" className="h-12 w-12 object-contain" />
              </div>
              <div>
                <p className="text-sm text-slate-500">邯郸市第一医院</p>
                <h1 className="mt-1 text-2xl font-semibold leading-tight text-slate-950 sm:text-3xl">围手术期手术风险评估系统</h1>
              </div>
            </div>
            <p className="mt-8 max-w-2xl text-base leading-8 text-slate-600">
              面向 4 级手术患者，把术前讨论、术中监测和术后干预串成一条可汇报、可追踪的风险管理链路。
            </p>
            <div className="mt-10 grid gap-4 sm:grid-cols-3">
              {[
                ['术前', '专家讨论与风险预测'],
                ['术中', '生理电监测与报警'],
                ['术后', '二次干预与并发症预防'],
              ].map(([stage, text]) => (
                <div key={stage} className="rounded-md border border-slate-200 bg-slate-50 p-4">
                  <p className="text-lg font-semibold text-slate-950">{stage}</p>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{text}</p>
                </div>
              ))}
            </div>
            <div className="mt-10 rounded-md border border-blue-200 bg-blue-50 p-5">
              <p className="text-sm font-semibold text-blue-700">东软系统联通</p>
              <p className="mt-2 text-sm leading-6 text-blue-900">同步 4 级手术患者后，自动形成待评估队列和单患者围手术期业务流。</p>
            </div>
          </section>
          <section className="border-t border-slate-200 bg-slate-50 px-8 py-10 sm:px-12 lg:border-l lg:border-t-0 lg:py-16">
            <div className="mx-auto max-w-sm">
              <p className="text-sm font-semibold text-slate-500">系统登录</p>
              <h2 className="mt-3 text-2xl font-semibold text-slate-950">进入系统</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">用于院内汇报和信息科试运行环境。</p>
              <form onSubmit={handleSubmit} className="mt-8 space-y-5">
                <label className="block">
                  <span className="text-sm font-medium text-slate-700">账号</span>
                  <input
                    defaultValue="demo"
                    className="mt-2 h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-slate-700">密码</span>
                  <input
                    type="password"
                    defaultValue="123456"
                    className="mt-2 h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
                  />
                </label>
                <button
                  type="submit"
                  className="inline-flex h-11 w-full items-center justify-center rounded-md bg-brand-blue px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-brand-blue/30"
                >
                  登录
                </button>
              </form>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

const AppRoutes: React.FC = () => {
  return (
    <Routes>
      <Route
        element={
          <CaseMetadataProvider>
            <MainLayout />
          </CaseMetadataProvider>
        }
      >
        <Route
          path="/home"
          element={
            <ErrorBoundary level="page">
              <HomePage />
            </ErrorBoundary>
          }
        />
        <Route
          path="/worklist"
          element={
            <ErrorBoundary level="page">
              <WorklistPage />
            </ErrorBoundary>
          }
        />
        <Route
          path="/case/:patientId"
          element={
            <ErrorBoundary level="page">
              <CasePage />
            </ErrorBoundary>
          }
        />
        <Route path="/case" element={<Navigate to={`/case/${perioperativePatients[0].id}`} replace />} />
        <Route
          path="/"
          element={
            <ErrorBoundary level="page">
              <HomePage />
            </ErrorBoundary>
          }
        />
        <Route
          path="*"
          element={
            <ErrorBoundary level="page">
              <HomePage />
            </ErrorBoundary>
          }
        />
      </Route>
    </Routes>
  );
}


// --- Layout Components ---

const useIsDesktop = (): boolean => {
  const getIsDesktop = () => {
    if (typeof window === 'undefined') {
      return true;
    }

    return window.matchMedia('(min-width: 1024px)').matches;
  };

  const [isDesktop, setIsDesktop] = React.useState(getIsDesktop);

  React.useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const mediaQuery = window.matchMedia('(min-width: 1024px)');

    const handleChange = (event: MediaQueryListEvent) => {
      setIsDesktop(event.matches);
    };

    setIsDesktop(mediaQuery.matches);

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }

    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, []);

  return isDesktop;
};

interface SidebarProps {
  collapsed: boolean;
  isDesktop: boolean;
  isMobileOpen: boolean;
  lastPatientId: string;
  onCloseMobile: () => void;
  onToggleCollapse: () => void;
}

interface HeaderProps {
  isDesktop: boolean;
  isSidebarCollapsed: boolean;
  isMobileSidebarOpen: boolean;
  onToggleSidebar: () => void;
}

const MainLayout: React.FC = () => {
  const location = useLocation();
  const isDesktop = useIsDesktop();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = React.useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = React.useState(false);
  const [lastPatientId, setLastPatientId] = React.useState(perioperativePatients[0].id);
  const [scrollNode, setScrollNode] = React.useState<HTMLDivElement | null>(null);
  const [showScrollButtons, setShowScrollButtons] = React.useState(false);
  const [highlightLatest, setHighlightLatest] = React.useState(false);
  const autoFollowRef = React.useRef(true);
  const handleMainRef = React.useCallback((node: HTMLDivElement | null) => {
    setScrollNode(node);
  }, []);
  const scrollToTop = React.useCallback(() => {
    if (!scrollNode) return;
    scrollNode.scrollTo({ top: 0, behavior: 'smooth' });
    setHighlightLatest(false);
  }, [scrollNode]);
  const scrollToLatest = React.useCallback(() => {
    if (!scrollNode) return;
    scrollNode.scrollTo({ top: scrollNode.scrollHeight, behavior: 'smooth' });
    setHighlightLatest(false);
  }, [scrollNode]);

  React.useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const updateAppHeight = () => {
      const height = window.innerHeight;
      document.documentElement.style.setProperty('--app-height', `${height}px`);
    };

    updateAppHeight();

    window.addEventListener('resize', updateAppHeight);
    window.addEventListener('orientationchange', updateAppHeight);

    return () => {
      window.removeEventListener('resize', updateAppHeight);
      window.removeEventListener('orientationchange', updateAppHeight);
    };
  }, []);

  React.useEffect(() => {
    const currentPatientId = location.pathname.match(/^\/case\/([^/]+)/)?.[1];
    if (perioperativePatients.some((patient) => patient.id === currentPatientId)) {
      setLastPatientId(currentPatientId);
    }
  }, [location.pathname]);

  React.useEffect(() => {
    if (isDesktop) {
      setIsMobileSidebarOpen(false);
      return;
    }

    setIsSidebarCollapsed(false);
  }, [isDesktop]);

  const handleSidebarToggle = () => {
    if (isDesktop) {
      setIsSidebarCollapsed((previous) => !previous);
      return;
    }

    setIsMobileSidebarOpen((previous) => !previous);
  };

  const closeMobileSidebar = () => setIsMobileSidebarOpen(false);
  React.useEffect(() => {
    if (!scrollNode) {
      return;
    }
    const handleScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = scrollNode;
      const nearBottom = scrollHeight - (scrollTop + clientHeight) < 48;
      autoFollowRef.current = nearBottom;
      if (nearBottom) {
        setHighlightLatest(false);
      }
      const canScroll = scrollHeight - clientHeight > 160;
      setShowScrollButtons(canScroll && scrollTop > 120);
    };
    handleScroll();
    scrollNode.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      scrollNode.removeEventListener('scroll', handleScroll);
    };
  }, [scrollNode]);

  React.useEffect(() => {
    const handleScrollTop = () => scrollToTop();
    const handleScrollLatest = () => {
      if (autoFollowRef.current) {
        scrollToLatest();
        return;
      }
      setHighlightLatest(true);
    };
    bus.addEventListener('scroll:top', handleScrollTop);
    bus.addEventListener('scroll:latest', handleScrollLatest);
    return () => {
      bus.removeEventListener('scroll:top', handleScrollTop);
      bus.removeEventListener('scroll:latest', handleScrollLatest);
    };
  }, [scrollToTop, scrollToLatest]);

  return (
    <div
      className="relative flex min-h-screen bg-slate-100 font-sans overflow-x-hidden lg:h-screen lg:overflow-hidden"
      style={{ minHeight: 'var(--app-height, 100vh)' }}
    >
      {!isDesktop && isMobileSidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/35 lg:hidden transition-smooth"
          onClick={closeMobileSidebar}
          aria-hidden="true"
        />
      )}
      <Sidebar
        collapsed={isSidebarCollapsed}
        isDesktop={isDesktop}
        isMobileOpen={isMobileSidebarOpen}
        lastPatientId={lastPatientId}
        onCloseMobile={closeMobileSidebar}
        onToggleCollapse={() => setIsSidebarCollapsed((previous) => !previous)}
      />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header
          isDesktop={isDesktop}
          isSidebarCollapsed={isSidebarCollapsed}
          isMobileSidebarOpen={isMobileSidebarOpen}
          onToggleSidebar={handleSidebarToggle}
        />
        <main
          ref={handleMainRef}
          className="flex-1 overflow-y-auto min-h-0"
        >
          <Outlet />
        </main>
      </div>
      <FloatingScrollButtons
        visible={showScrollButtons || highlightLatest}
        highlightLatest={highlightLatest}
        onScrollTop={scrollToTop}
        onScrollLatest={() => scrollToLatest()}
      />
    </div>
  );
};


const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  isDesktop,
  isMobileOpen,
  lastPatientId,
  onCloseMobile,
  onToggleCollapse,
}) => {
  const location = useLocation();
  const activeMeta = getRouteMeta(location.pathname);
  const casePath = `/case/${lastPatientId}`;
  const navItems: Array<{ to: string; icon: IconName; label: string }> = [
    { to: '/home', icon: 'hospital', label: ROUTE_META.home.navLabel },
    { to: '/worklist', icon: 'clipboardList', label: ROUTE_META.worklist.navLabel },
    { to: casePath, icon: 'shieldCheck', label: ROUTE_META.case.navLabel },
  ];
  

  return (
    <aside
      className={`bg-slate-950 text-white flex flex-col flex-shrink-0 transition-smooth duration-300 w-64
        ${collapsed ? 'lg:w-20' : 'lg:w-64'}
        fixed inset-y-0 left-0 z-40 transform
        ${isMobileOpen ? 'translate-x-0' : '-translate-x-full'}
        lg:relative lg:translate-x-0`}
      aria-hidden={!isDesktop && !isMobileOpen}
      role="navigation"
    >
      <div
        className={`h-20 flex items-center border-b border-slate-800 px-4 ${collapsed ? 'lg:px-3 lg:justify-center' : ''}`}
      >
        <div className="flex items-center flex-1 min-w-0">
          <div
            className={`h-10 w-10 rounded-2xl bg-white flex items-center justify-center ${collapsed ? '' : 'mr-2'} flex-shrink-0`}
          >
            <img src="/logo.png" alt="" className="h-9 w-9 object-contain" />
          </div>
          <div className={`ml-2 ${collapsed ? 'lg:hidden' : ''}`}>
            <h1 className="text-base font-semibold leading-tight text-white">邯郸市第一医院</h1>
            <p className="text-xs text-slate-300">围手术期手术风险评估</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="ml-2 inline-flex h-11 w-11 items-center justify-center rounded-md text-gray-400 hover:text-white hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-white lg:hidden"
          aria-label="关闭导航"
        >
          <Icon name="x" className="h-5 w-5" />
        </button>
      </div>
      <nav className="flex-1 px-2 py-4 space-y-2 overflow-y-auto" aria-label="主导航">
        <div className={`px-4 pb-2 text-[11px] font-semibold tracking-[0.26em] text-slate-400 uppercase ${collapsed ? 'lg:hidden' : ''}`}>
          核心模块
        </div>
        {navItems.map((item) => (
          <NavLink
            key={item.label}
            to={item.to}
            end
            onClick={() => {
              if (!isDesktop) {
                onCloseMobile();
              }
            }}
            className={({ isActive }) =>
              `group flex items-center rounded-md transition-colors px-4 ${
                collapsed ? 'lg:px-3 lg:justify-center' : ''
              } min-h-11 py-2.5 text-sm font-medium ${
                isActive
                  ? 'border border-slate-700 bg-slate-800 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`
            }
          >
            <Icon
              name={item.icon}
              className={`h-5 w-5 ${collapsed ? '' : 'mr-3'} transition-colors`}
            />
            <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="p-4 border-t border-gray-700 mt-auto space-y-3">
        <div className={`rounded-md border border-slate-800 bg-slate-900 p-3 ${collapsed ? 'lg:hidden' : ''}`}>
          <p className="text-[10px] font-semibold tracking-[0.26em] text-slate-400 uppercase">当前模块</p>
          <p className="mt-2 text-sm font-semibold text-white">{activeMeta.badge}</p>
          <p className="mt-1 text-xs leading-5 text-slate-300">{activeMeta.subtitle}</p>
        </div>
        <div className={`flex items-center ${collapsed ? 'lg:justify-center' : ''}`}>
          <div className="h-10 w-10 rounded-full border border-slate-700 bg-slate-800 text-blue-200 flex items-center justify-center font-bold">围</div>
          <div className={`ml-3 text-left ${collapsed ? 'lg:hidden' : ''}`}>
            <p className="text-sm font-semibold text-white">围术期管理</p>
            <p className="text-xs text-gray-300">风险评估与干预</p>
          </div>
        </div>
        {isDesktop && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden min-h-11 w-full items-center justify-center rounded-xl border border-slate-800 px-3 py-2 text-xs font-medium text-gray-300 transition-colors hover:bg-slate-800 hover:text-white lg:flex"
            aria-label={collapsed ? '展开导航栏' : '收起导航栏'}
          >
            <Icon name={collapsed ? 'chevronRight' : 'chevronLeft'} className="h-4 w-4" />
            <span className={`ml-2 ${collapsed ? 'lg:hidden' : ''}`}>{collapsed ? '展开导航' : '收起导航'}</span>
          </button>
        )}
      </div>
    </aside>
  );
};

const Header: React.FC<HeaderProps> = ({
  isDesktop,
  isSidebarCollapsed,
  isMobileSidebarOpen,
  onToggleSidebar,
}) => {
  const location = useLocation();
  const exportMenuRef = React.useRef<HTMLDivElement | null>(null);
  const [isExportMenuOpen, setIsExportMenuOpen] = React.useState(false);
  const [exportMessage, setExportMessage] = React.useState('');
  const { caseNumber } = useCaseMetadata();
  const meta = getRouteMeta(location.pathname);
  const displayCaseNumber = location.pathname.startsWith('/case') ? caseNumber.trim() : '';
  const currentPatient = React.useMemo(() => {
    const patientId = location.pathname.match(/^\/case\/([^/]+)/)?.[1];
    return perioperativePatients.find((patient) => patient.id === patientId);
  }, [location.pathname]);

  const currentDate = new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });

  const toggleIcon = isDesktop
    ? (isSidebarCollapsed ? 'chevronRight' : 'chevronLeft')
    : (isMobileSidebarOpen ? 'x' : 'menu');
  const toggleLabel = isDesktop
    ? (isSidebarCollapsed ? '展开导航栏' : '收起导航栏')
    : (isMobileSidebarOpen ? '关闭导航栏' : '打开导航栏');

  React.useEffect(() => {
    if (!isExportMenuOpen) {
      return;
    }

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setIsExportMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [isExportMenuOpen]);

  const handleExportMenuToggle = () => {
    setIsExportMenuOpen((previous) => !previous);
  };

  const handleExportMenuClose = () => {
    setIsExportMenuOpen(false);
  };

  const handleExportMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      setIsExportMenuOpen(false);
    }
  };

  React.useEffect(() => {
    if (!exportMessage) {
      return;
    }

    const timer = window.setTimeout(() => {
      setExportMessage('');
    }, 3200);

    return () => window.clearTimeout(timer);
  }, [exportMessage]);

  const handleExport = (format: 'markdown' | 'word' | 'pdf' | 'json') => {
    const main = document.querySelector('main');
    const title = meta.title;
    const exportedAt = new Date().toISOString();
    const filenameBase = (currentPatient ? `${currentPatient.name}-${meta.navLabel}` : meta.navLabel).replace(/[\\/:*?"<>|]/g, '') || '围手术期管理';
    const text = main?.innerText?.trim() || `${title}\n${meta.subtitle}`;
    const html = main?.innerHTML || `<h1>${title}</h1><p>${meta.subtitle}</p>`;
    const notifyExport = (filename: string) => {
      setExportMessage(`已导出当前${currentPatient ? '患者' : '页面'}资料：${filename}`);
    };

    if (format === 'markdown') {
      const filename = `${filenameBase}.md`;
      exportMarkdown(`# ${title}\n\n${meta.subtitle}\n\n${text}\n`, filename);
      notifyExport(filename);
      return;
    }

    if (format === 'word') {
      const filename = `${filenameBase}.docx`;
      exportWordFromHtml(`<article class="prose"><h1>${title}</h1><p>${meta.subtitle}</p>${html}</article>`, filename);
      notifyExport(filename);
      return;
    }

    if (format === 'pdf') {
      printHtml(`<article class="prose"><h1>${title}</h1><p>${meta.subtitle}</p>${html}</article>`, title);
      setExportMessage('已打开打印/PDF 预览，请在浏览器中保存或打印。');
      return;
    }

    const filename = `${filenameBase}.json`;
    const patientFlowSnapshot = currentPatient
      ? JSON.parse(window.sessionStorage.getItem(`perioperative-case-flow:${currentPatient.id}`) || 'null')
      : null;
    exportJSON(
      {
        route: location.pathname,
        title,
        subtitle: meta.subtitle,
        exportedAt,
        patient: currentPatient || null,
        patientFlow: patientFlowSnapshot,
        patients: currentPatient ? undefined : perioperativePatients,
        content: text,
      },
      filename,
    );
    notifyExport(filename);
  };

  return (
    <header className="flex-shrink-0 border-b border-gray-200 bg-white z-10 shadow-soft">
      <div className="flex flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            className="mt-1 inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-gray-600 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand-blue/40"
            aria-label={toggleLabel}
            aria-expanded={isDesktop ? !isSidebarCollapsed : isMobileSidebarOpen}
          >
            <Icon name={toggleIcon} className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
              <span className="inline-flex items-center rounded-full border border-blue-100 bg-blue-50 px-3 py-1 font-semibold text-brand-blue">
                {meta.badge}
              </span>
              {displayCaseNumber && (
                <>
                  <span>病例号：{displayCaseNumber}</span>
                  <span className="hidden sm:inline" aria-hidden="true">|</span>
                </>
              )}
              <span className="truncate">{currentDate}</span>
            </div>
            <h1 className="mt-2 text-xl font-semibold text-gray-800 sm:text-2xl">{meta.title}</h1>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-gray-600">{meta.subtitle}</p>
          </div>
        </div>
        <div className="flex items-center flex-wrap gap-2 lg:justify-end">
          <div
            ref={exportMenuRef}
            className="relative"
            onKeyDown={handleExportMenuKeyDown}
          >
            <button
              id="global-export-trigger"
              title="导出"
              onClick={handleExportMenuToggle}
              aria-controls="global-export-panel"
              aria-expanded={isExportMenuOpen}
              aria-haspopup="menu"
              type="button"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand-blue/40 transition-smooth"
            >
              <Icon name="download" className="h-5 w-5" />
              <span>导出资料</span>
            </button>
            <div
              id="global-export-panel"
              role="menu"
              aria-labelledby="global-export-trigger"
              className={`mt-2 w-48 rounded-lg border border-slate-200 bg-white p-1 shadow-strong transition-smooth ${
                isExportMenuOpen ? 'block' : 'hidden'
              }`}
            >
              <button
                onClick={() => handleExport('markdown')}
                role="menuitem"
                className="block min-h-11 w-full rounded-md px-4 py-2 text-left text-sm text-gray-700 hover:bg-blue-50 transition-smooth"
                onFocus={() => setIsExportMenuOpen(true)}
                onClickCapture={handleExportMenuClose}
                type="button"
              >
                导出 Markdown
              </button>
              <button
                onClick={() => handleExport('word')}
                role="menuitem"
                className="block min-h-11 w-full rounded-md px-4 py-2 text-left text-sm text-gray-700 hover:bg-blue-50 transition-smooth"
                onFocus={() => setIsExportMenuOpen(true)}
                onClickCapture={handleExportMenuClose}
                type="button"
              >
                导出 Word
              </button>
              <button
                onClick={() => handleExport('pdf')}
                role="menuitem"
                className="block min-h-11 w-full rounded-md px-4 py-2 text-left text-sm text-gray-700 hover:bg-blue-50 transition-smooth"
                onFocus={() => setIsExportMenuOpen(true)}
                onClickCapture={handleExportMenuClose}
                type="button"
              >
                打印/PDF
              </button>
              <button
                onClick={() => handleExport('json')}
                role="menuitem"
                className="block min-h-11 w-full rounded-md px-4 py-2 text-left text-sm text-gray-700 hover:bg-blue-50 transition-smooth"
                onFocus={() => setIsExportMenuOpen(true)}
                onClickCapture={handleExportMenuClose}
                type="button"
              >
                导出 JSON
              </button>
            </div>
          </div>
          <button
            title="打印"
            onClick={() => handleExport('pdf')}
            type="button"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand-blue/40"
          >
            <Icon name="printer" className="h-5 w-5" />
            <span>打印预览</span>
          </button>
        </div>
      </div>
      {exportMessage && (
        <div key={exportMessage} className="status-line border-t border-blue-100 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-800 sm:px-6" role="status">
          {exportMessage}
        </div>
      )}
    </header>
  );
};

interface FloatingScrollButtonsProps {
  visible: boolean;
  highlightLatest: boolean;
  onScrollTop: () => void;
  onScrollLatest: () => void;
}

const FloatingScrollButtons: React.FC<FloatingScrollButtonsProps> = ({
  visible,
  highlightLatest,
  onScrollTop,
  onScrollLatest,
}) => {
  return (
    <div
      className={`fixed bottom-6 right-6 z-40 flex flex-col gap-2 transition-smooth ${
        visible ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-2 pointer-events-none'
      }`}
    >
      <button
        type="button"
        onClick={onScrollTop}
        className="flex min-h-11 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-gray-600 shadow-medium hover:shadow-strong transition-smooth card-hover"
      >
        <Icon name="chevronDown" className="h-4 w-4 -rotate-90" />
        返回顶部
      </button>
      <button
        type="button"
        onClick={onScrollLatest}
        className={`flex min-h-11 items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white shadow-medium transition-smooth card-hover ${
          highlightLatest ? 'bg-brand-blue' : 'bg-brand-blue hover:bg-blue-700'
        }`}
      >
        <Icon name="chevronDown" className="h-4 w-4" />
        查看底部
        {highlightLatest && <span className="ml-1 h-2 w-2 rounded-full bg-white animate-ping" />}
      </button>
    </div>
  );
};

export default App;
