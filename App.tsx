
import React from 'react';
import { MemoryRouter, Routes, Route, NavLink, useLocation, Outlet } from 'react-router-dom';
import { AdminPage } from './pages/AdminPage';
import { QCPage } from './pages/QCPage';
import { FreeQAPage } from './pages/FreeQAPage';
import { GeneratorPage } from './pages/GeneratorPage';
import { Icon, type IconName } from './components/common/Icon';
import { emitExport, bus } from './lib/events';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CaseMetadataProvider, useCaseMetadata } from './lib/caseMetadata';

/**
 * Manually parses the initial path from the full window.location.href.
 * This is necessary because the sandboxed environment provides an unreliable
 * `window.location.pathname`. This function finds the UUID-like basename in the
 * href and returns the path segment that follows it.
 * @returns {string} The initial path for the MemoryRouter.
 */
const getInitialPath = (): string => {
  const href = window.location.href;
  
  const match = href.match(/\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);

  if (match && match[0]) {
    const basename = match[0];
    const basenameIndex = href.indexOf(basename);
    
    if (basenameIndex !== -1) {
      let path = href.substring(basenameIndex + basename.length);
      
      const queryIndex = path.indexOf('?');
      if (queryIndex !== -1) {
        path = path.substring(0, queryIndex);
      }
      const hashIndex = path.indexOf('#');
      if (hashIndex !== -1) {
        path = path.substring(0, hashIndex);
      }

      if (!path.startsWith('/')) {
        path = '/' + path;
      }
      
      // Default to /preop if root is accessed
      return path === '/' ? '/preop' : path;
    }
  }

  try {
    const url = new URL(href);
    const path = url.pathname || '/';
    return path === '/' ? '/preop' : path;
  } catch (e) {
    return '/preop';
  }
};

type RouteMeta = {
  navLabel: string;
  title: string;
  subtitle: string;
  badge: string;
};

const ROUTE_META: Record<'preop' | 'difficultCase' | 'qc' | 'qa' | 'admin' | 'fallback', RouteMeta> = {
  preop: {
    navLabel: '术前评估',
    title: '术前风险量化与讨论生成',
    subtitle: '将关键指标录入、低中高风险判定、讨论生成与归档输出收束为一条可汇报的闭环链路。',
    badge: '术前关口前置',
  },
  difficultCase: {
    navLabel: 'MDT 共识',
    title: 'MDT 共识与方案生成',
    subtitle: '面向疑难病例展示多学科协同、方案比选与主持总结沉淀能力。',
    badge: '多学科协同',
  },
  qc: {
    navLabel: '质控复核',
    title: '文书质控与风险复核',
    subtitle: '通过结构化扫描、问题定位和整改建议，证明系统具备规范性复核能力。',
    badge: '规范质控',
  },
  qa: {
    navLabel: '病例问答',
    title: '病例智能问答与连续追问',
    subtitle: '围绕同一病例持续追问，展示上下文记忆、风险解释与辅助判断能力。',
    badge: '智能问答',
  },
  admin: {
    navLabel: '权限管理',
    title: '角色与权限管理',
    subtitle: '演示多角色权限边界与系统治理能力。',
    badge: '治理配置',
  },
  fallback: {
    navLabel: '系统总览',
    title: '数智术安演示系统',
    subtitle: '面向院领导、信息科和客户演示的一体化术前安全与文书平台。',
    badge: '系统总览',
  },
};

const getRouteMeta = (pathname: string): RouteMeta => {
  if (pathname.startsWith('/preop')) return ROUTE_META.preop;
  if (pathname.startsWith('/difficult-case')) return ROUTE_META.difficultCase;
  if (pathname.startsWith('/qc')) return ROUTE_META.qc;
  if (pathname.startsWith('/qa')) return ROUTE_META.qa;
  if (pathname.startsWith('/admin')) return ROUTE_META.admin;
  return ROUTE_META.fallback;
};


const App: React.FC = () => {
  const initialPath = getInitialPath();

  return (
    <ErrorBoundary
      level="global"
      onError={(error, errorInfo) => {
        // TODO: 在生产环境中上报到错误监控服务
        console.error('Global error:', error, errorInfo);
      }}
    >
      <MemoryRouter initialEntries={[initialPath]}>
        <AppRoutes />
      </MemoryRouter>
    </ErrorBoundary>
  );
};

const AppRoutes: React.FC = () => {
  const location = useLocation();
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
          path="/preop"
          element={
            <ErrorBoundary level="page">
              <GeneratorPage key={location.pathname} mode="preop" />
            </ErrorBoundary>
          }
        />
        <Route
          path="/difficult-case"
          element={
            <ErrorBoundary level="page">
              <GeneratorPage key={location.pathname} mode="difficult_case" />
            </ErrorBoundary>
          }
        />
        <Route
          path="/qc"
          element={
            <ErrorBoundary level="page">
              <QCPage />
            </ErrorBoundary>
          }
        />
        <Route
          path="/qa"
          element={
            <ErrorBoundary level="page">
              <FreeQAPage />
            </ErrorBoundary>
          }
        />
        <Route
          path="/admin"
          element={
            <ErrorBoundary level="page">
              <AdminPage />
            </ErrorBoundary>
          }
        />
        <Route
          path="/"
          element={
            <ErrorBoundary level="page">
              <GeneratorPage key="default-preop" mode="preop" />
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
  const isDesktop = useIsDesktop();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = React.useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = React.useState(false);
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
      className="relative flex min-h-screen lg:h-screen gradient-bg-subtle font-sans overflow-x-hidden lg:overflow-hidden"
      style={{ minHeight: 'var(--app-height, 100vh)' }}
    >
      {!isDesktop && isMobileSidebarOpen && (
        <div
          className="fixed inset-0 z-30 backdrop-blur-sm bg-black/40 lg:hidden transition-smooth"
          onClick={closeMobileSidebar}
          aria-hidden="true"
        />
      )}
      <Sidebar
        collapsed={isSidebarCollapsed}
        isDesktop={isDesktop}
        isMobileOpen={isMobileSidebarOpen}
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
  onCloseMobile,
  onToggleCollapse,
}) => {
  const location = useLocation();
  const activeMeta = getRouteMeta(location.pathname);
  const navItems: Array<{ to: string; icon: IconName; label: string }> = [
    { to: '/preop', icon: 'fileSignature', label: ROUTE_META.preop.navLabel },
    { to: '/difficult-case', icon: 'users', label: ROUTE_META.difficultCase.navLabel },
    { to: '/qc', icon: 'shieldCheck', label: ROUTE_META.qc.navLabel },
    { to: '/qa', icon: 'helpCircle', label: ROUTE_META.qa.navLabel },
    // { to: '/admin', icon: 'users', label: '权限管理' }, // Admin page exists but is hidden from nav for now
  ];
  

  return (
    <aside
      className={`glass-dark text-white flex flex-col flex-shrink-0 transition-smooth duration-300 w-64
        ${collapsed ? 'lg:w-20' : 'lg:w-64'}
        fixed inset-y-0 left-0 z-40 transform shadow-strong
        ${isMobileOpen ? 'translate-x-0' : '-translate-x-full'}
        lg:relative lg:translate-x-0`}
      aria-hidden={!isDesktop && !isMobileOpen}
      role="navigation"
    >
      <div
        className={`h-20 flex items-center border-b border-white/10 px-4 ${collapsed ? 'lg:px-3 lg:justify-center' : ''}`}
      >
        <div className="flex items-center flex-1 min-w-0">
          <div
            className={`h-10 w-10 rounded-2xl bg-white/95 flex items-center justify-center ${collapsed ? '' : 'mr-2'} flex-shrink-0`}
          >
            <img src="/logo.png" alt="" className="h-9 w-9 object-contain" />
          </div>
          <div className={`ml-2 ${collapsed ? 'lg:hidden' : ''}`}>
            <h1 className="text-base font-semibold leading-tight text-white">邯郸市第一医院</h1>
            <p className="text-xs text-slate-300">数智术安演示系统</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="ml-2 inline-flex items-center justify-center rounded-md p-2 text-gray-400 hover:text-white hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-white lg:hidden"
          aria-label="关闭导航"
        >
          <Icon name="x" className="h-5 w-5" />
        </button>
      </div>
      <nav className="flex-1 px-2 py-4 space-y-2 overflow-y-auto" aria-label="主导航">
        <div className={`px-4 pb-2 text-[11px] font-semibold tracking-[0.26em] text-slate-400 uppercase ${collapsed ? 'lg:hidden' : ''}`}>
          核心演示模块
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
              } py-2.5 text-sm font-medium ${
                isActive
                  ? 'border border-blue-300/20 bg-blue-400/14 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.04)]'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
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
        <div className={`rounded-2xl border border-white/10 bg-white/5 p-3 ${collapsed ? 'lg:hidden' : ''}`}>
          <p className="text-[10px] font-semibold tracking-[0.26em] text-slate-400 uppercase">演示焦点</p>
          <p className="mt-2 text-sm font-semibold text-white">{activeMeta.badge}</p>
          <p className="mt-1 text-xs leading-5 text-slate-300">{activeMeta.subtitle}</p>
          <p className="mt-2 text-[11px] text-slate-400">适用对象：医院领导 / 信息科 / 客户汇报</p>
        </div>
        <div className={`flex items-center ${collapsed ? 'lg:justify-center' : ''}`}>
          <div className="h-10 w-10 rounded-full bg-brand-green/20 border border-brand-green/20 text-brand-green flex items-center justify-center font-bold">演</div>
          <div className={`ml-3 text-left ${collapsed ? 'lg:hidden' : ''}`}>
            <p className="text-sm font-semibold text-white">演示账号</p>
            <p className="text-xs text-gray-300">围术期数智安全平台</p>
          </div>
        </div>
        {isDesktop && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:flex items-center justify-center w-full rounded-xl border border-white/10 px-3 py-2 text-xs font-medium text-gray-300 transition-colors hover:bg-white/6 hover:text-white"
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
  const { caseNumber } = useCaseMetadata();
  const meta = getRouteMeta(location.pathname);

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

  return (
    <header className="glass border-b border-gray-200 flex-shrink-0 z-10 shadow-soft">
      <div className="flex flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            className="mt-1 inline-flex items-center justify-center rounded-full border border-slate-200 bg-white/85 p-2 text-gray-600 hover:bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue/40"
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
              <span>病例号：{caseNumber?.trim() || '—'}</span>
              <span className="hidden sm:inline" aria-hidden="true">|</span>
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
              title="导出"
              onClick={handleExportMenuToggle}
              aria-haspopup="menu"
              aria-expanded={isExportMenuOpen}
              type="button"
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/90 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue/40 transition-smooth"
            >
              <Icon name="download" className="h-5 w-5" />
              <span>导出演示材料</span>
            </button>
            <div
              className={`absolute right-0 mt-2 min-w-[160px] overflow-hidden rounded-2xl glass border-gray-200 shadow-strong transition-smooth ${
                isExportMenuOpen ? 'block slide-in-bottom' : 'hidden'
              }`}
              role="menu"
            >
              <button
                onClick={() => emitExport('export:markdown')}
                className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-blue-50 transition-smooth"
                role="menuitem"
                onFocus={() => setIsExportMenuOpen(true)}
                onClickCapture={handleExportMenuClose}
                type="button"
              >
                导出 Markdown
              </button>
              <button
                onClick={() => emitExport('export:word')}
                className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-blue-50 transition-smooth"
                role="menuitem"
                onFocus={() => setIsExportMenuOpen(true)}
                onClickCapture={handleExportMenuClose}
                type="button"
              >
                导出 Word
              </button>
              <button
                onClick={() => emitExport('export:pdf')}
                className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-blue-50 transition-smooth"
                role="menuitem"
                onFocus={() => setIsExportMenuOpen(true)}
                onClickCapture={handleExportMenuClose}
                type="button"
              >
                导出/打印 PDF
              </button>
              <button
                onClick={() => emitExport('export:json')}
                className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-blue-50 transition-smooth"
                role="menuitem"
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
            onClick={() => emitExport('export:pdf')}
            type="button"
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/90 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue/40"
          >
            <Icon name="printer" className="h-5 w-5" />
            <span>打印预览</span>
          </button>
        </div>
      </div>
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
        className="flex items-center gap-2 rounded-full border glass px-4 py-2 text-xs font-semibold text-gray-600 shadow-medium hover:shadow-strong transition-smooth card-hover"
      >
        <Icon name="chevronDown" className="h-4 w-4 -rotate-90" />
        返回顶部
      </button>
      <button
        type="button"
        onClick={onScrollLatest}
        className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white shadow-medium transition-smooth card-hover ${
          highlightLatest ? 'bg-brand-blue shadow-glow-blue' : 'bg-brand-blue/90 hover:bg-brand-blue shadow-glow-blue'
        }`}
      >
        <Icon name="chevronDown" className="h-4 w-4" />
        查看最新
        {highlightLatest && <span className="ml-1 h-2 w-2 rounded-full bg-white animate-ping" />}
      </button>
    </div>
  );
};

export default App;
