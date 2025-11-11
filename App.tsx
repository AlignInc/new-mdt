
import React from 'react';
import { MemoryRouter, Routes, Route, NavLink, useLocation, Outlet } from 'react-router-dom';
import { AdminPage } from './pages/AdminPage';
import { QCPage } from './pages/QCPage';
import { FreeQAPage } from './pages/FreeQAPage';
import { GeneratorPage } from './pages/GeneratorPage';
import { Icon, type IconName } from './components/common/Icon';
import { HButton } from './components/ui/HButton';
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
          style={{ minHeight: 'calc(var(--app-height, 100vh) - 4rem)', height: 'calc(var(--app-height, 100vh) - 4rem)' }}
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
  const navItems: Array<{ to: string; icon: IconName; label: string }> = [
    { to: '/preop', icon: 'fileSignature', label: '术前讨论' },
    { to: '/difficult-case', icon: 'users', label: 'MDT 记录' },
    { to: '/qc', icon: 'shieldCheck', label: '病历质控' },
    { to: '/qa', icon: 'helpCircle', label: '自由问答' },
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
        className={`h-16 flex items-center border-b border-gray-700 px-4 ${collapsed ? 'lg:px-3 lg:justify-center' : ''}`}
      >
        <div className="flex items-center flex-1 min-w-0">
          <div
            className={`h-10 w-10 bg-white rounded-full flex items-center justify-center ${collapsed ? '' : 'mr-2'} flex-shrink-0`}
          >
            <img src="/logo.png" alt="" className="h-9 w-9 object-contain" />
          </div>
          <div className={`ml-2 ${collapsed ? 'lg:hidden' : ''}`}>
            <h1 className="text-base font-bold leading-tight text-white">邯郸市第一医院</h1>
            <p className="text-xs text-gray-300">文书系统</p>
          </div>
        </div>
        <HButton
          type="button"
          onClick={onCloseMobile}
          className="ml-2 inline-flex items-center justify-center rounded-md p-2 text-gray-400 hover:text-white hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-white lg:hidden"
          aria-label="关闭导航"
        >
          <Icon name="x" className="h-5 w-5" />
        </HButton>
      </div>
      <nav className="flex-1 px-2 py-4 space-y-2 overflow-y-auto" aria-label="主导航">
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
                  ? 'bg-brand-blue text-white'
                  : 'text-gray-300 hover:bg-gray-700 hover:text-white'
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
        <div className={`flex items-center ${collapsed ? 'lg:justify-center' : ''}`}>
          <div className="h-10 w-10 rounded-full bg-brand-green flex items-center justify-center font-bold">L</div>
          <div className={`ml-3 text-left ${collapsed ? 'lg:hidden' : ''}`}>
            <p className="text-sm font-semibold text-white">李医生</p>
            <p className="text-xs text-gray-300">普外科 主任医师</p>
          </div>
        </div>
        {isDesktop && (
          <HButton
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:flex items-center justify-center w-full rounded-md border border-gray-700 px-3 py-2 text-xs font-medium text-gray-300 transition-colors hover:bg-gray-700 hover:text-white"
            aria-label={collapsed ? '展开导航栏' : '收起导航栏'}
          >
            <Icon name={collapsed ? 'chevronRight' : 'chevronLeft'} className="h-4 w-4" />
            <span className={`ml-2 ${collapsed ? 'lg:hidden' : ''}`}>{collapsed ? '展开导航' : '收起导航'}</span>
          </HButton>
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

  const getPageTitle = () => {
      if (location.pathname.startsWith('/preop')) return '术前讨论';
      if (location.pathname.startsWith('/difficult-case')) return 'MDT 记录';
      if (location.pathname.startsWith('/qc')) return '病历质控';
      if (location.pathname.startsWith('/qa')) return '自由问答';
      if (location.pathname.startsWith('/admin')) return '角色与权限';
      return '文书系统';
  }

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
    <header className="h-16 glass border-b border-gray-200 flex-shrink-0 z-10 shadow-soft">
      <div className="flex items-center justify-between h-full px-4 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <HButton
            type="button"
            onClick={onToggleSidebar}
            className="inline-flex items-center justify-center rounded-md p-2 text-gray-600 hover:bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue/40"
            aria-label={toggleLabel}
            aria-expanded={isDesktop ? !isSidebarCollapsed : isMobileSidebarOpen}
          >
            <Icon name={toggleIcon} className="h-5 w-5" />
          </HButton>
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-gray-800 truncate sm:text-xl">{getPageTitle()}</h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-gray-500 sm:text-sm">
              <span>病例号: {caseNumber?.trim() || '—'}</span>
              <span className="hidden sm:inline" aria-hidden="true">|</span>
              <span className="truncate">{currentDate}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center space-x-1 sm:space-x-2">
          <div
            ref={exportMenuRef}
            className="relative"
            onKeyDown={handleExportMenuKeyDown}
          >
            <HButton
              title="导出"
              onClick={handleExportMenuToggle}
              aria-haspopup="menu"
              aria-expanded={isExportMenuOpen}
              type="button"
              className="p-2 rounded-full hover:bg-white text-gray-600 focus:outline-none focus:ring-2 focus:ring-brand-blue/40 transition-smooth"
            >
              <Icon name="download" className="h-5 w-5" />
            </HButton>
            <div
              className={`absolute right-0 mt-2 min-w-[140px] overflow-hidden rounded-md glass border-gray-200 shadow-strong transition-smooth ${
                isExportMenuOpen ? 'block slide-in-bottom' : 'hidden'
              }`}
              role="menu"
            >
              <HButton
                onClick={() => emitExport('export:markdown')}
                className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-blue-50 transition-smooth"
                role="menuitem"
                onFocus={() => setIsExportMenuOpen(true)}
                onClickCapture={handleExportMenuClose}
                type="button"
              >
                导出 Markdown
              </HButton>
              <HButton
                onClick={() => emitExport('export:word')}
                className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-blue-50 transition-smooth"
                role="menuitem"
                onFocus={() => setIsExportMenuOpen(true)}
                onClickCapture={handleExportMenuClose}
                type="button"
              >
                导出 Word
              </HButton>
              <HButton
                onClick={() => emitExport('export:pdf')}
                className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-blue-50 transition-smooth"
                role="menuitem"
                onFocus={() => setIsExportMenuOpen(true)}
                onClickCapture={handleExportMenuClose}
                type="button"
              >
                导出/打印 PDF
              </HButton>
              <HButton
                onClick={() => emitExport('export:json')}
                className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-blue-50 transition-smooth"
                role="menuitem"
                onFocus={() => setIsExportMenuOpen(true)}
                onClickCapture={handleExportMenuClose}
                type="button"
              >
                导出 JSON
              </HButton>
            </div>
          </div>
          <HButton
            title="打印"
            onClick={() => emitExport('export:pdf')}
            type="button"
            className="p-2 rounded-full hover:bg-white text-gray-600 focus:outline-none focus:ring-2 focus:ring-brand-blue/40"
          >
            <Icon name="printer" className="h-5 w-5" />
          </HButton>
          <HButton
            title="设置"
            type="button"
            className="p-2 rounded-full hover:bg-white text-gray-500 focus:outline-none focus:ring-2 focus:ring-brand-blue/40"
          >
            <Icon name="settings" className="h-5 w-5" />
          </HButton>
          <HButton
            title="帮助"
            type="button"
            className="p-2 rounded-full hover:bg-white text-gray-500 focus:outline-none focus:ring-2 focus:ring-brand-blue/40"
          >
            <Icon name="helpCircle" className="h-5 w-5" />
          </HButton>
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
      <HButton
        type="button"
        onClick={onScrollTop}
        className="flex items-center gap-2 rounded-full border glass px-4 py-2 text-xs font-semibold text-gray-600 shadow-medium hover:shadow-strong transition-smooth card-hover"
      >
        <Icon name="chevronDown" className="h-4 w-4 -rotate-90" />
        返回顶部
      </HButton>
      <HButton
        type="button"
        onClick={onScrollLatest}
        className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white shadow-medium transition-smooth card-hover ${
          highlightLatest ? 'bg-brand-blue pulse-glow' : 'bg-brand-blue/90 hover:bg-brand-blue shadow-glow-blue'
        }`}
      >
        <Icon name="chevronDown" className="h-4 w-4" />
        查看最新
        {highlightLatest && <span className="ml-1 h-2 w-2 rounded-full bg-white animate-ping" />}
      </HButton>
    </div>
  );
};

export default App;
