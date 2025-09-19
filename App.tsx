
import React from 'react';
import { MemoryRouter, Routes, Route, NavLink, useLocation, Outlet } from 'react-router-dom';
import { AdminPage } from './pages/AdminPage';
import { QCPage } from './pages/QCPage';
import { FreeQAPage } from './pages/FreeQAPage';
import { GeneratorPage } from './pages/GeneratorPage';
import { Icon } from './components/common/Icon';
import { emitExport } from './lib/events';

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
    <MemoryRouter initialEntries={[initialPath]}>
      <AppRoutes />
    </MemoryRouter>
  );
};

const AppRoutes: React.FC = () => {
  const location = useLocation();
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route path="/preop" element={<GeneratorPage key={location.pathname} mode="preop" />} />
        <Route path="/difficult-case" element={<GeneratorPage key={location.pathname} mode="difficult_case" />} />
        <Route path="/qc" element={<QCPage />} />
        <Route path="/qa" element={<FreeQAPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/" element={<GeneratorPage key="default-preop" mode="preop" />} />
      </Route>
    </Routes>
  );
}


// --- Layout Components ---

const MainLayout: React.FC = () => (
  <div className="flex h-screen bg-gray-100 font-sans">
    <Sidebar />
    <div className="flex-1 flex flex-col overflow-hidden">
      <Header />
      <main className="flex-1 bg-gray-100 overflow-hidden min-h-0" style={{ height: 'calc(100vh - 4rem)' }}>
        <Outlet />
      </main>
    </div>
  </div>
);


const Sidebar: React.FC = () => {
  const navItems = [
    { to: '/preop', icon: 'fileSignature', label: '术前讨论' },
    { to: '/difficult-case', icon: 'users', label: 'MDT 记录' },
    { to: '/qc', icon: 'shieldCheck', label: '病历质控' },
    { to: '/qa', icon: 'helpCircle', label: '自由问答' },
    // { to: '/admin', icon: 'users', label: '权限管理' }, // Admin page exists but is hidden from nav for now
  ];
  

  return (
    <aside className="w-64 bg-gray-800 text-white flex flex-col flex-shrink-0">
      <div className="h-16 flex items-center justify-center px-4 border-b border-gray-700">
        <div className="h-10 w-10 bg-white rounded-full flex items-center justify-center mr-2 flex-shrink-0">
          <img src="/logo.png" alt="" className="h-9 w-9 object-contain" />
        </div>
        <div className="ml-1">
            <h1 className="text-base font-bold">邯郸市第一医院</h1>
            <p className="text-xs text-gray-400">文书系统</p>
        </div>
      </div>
      <nav className="flex-1 px-2 py-4 space-y-2">
        {navItems.map((item) => (
          <NavLink
            key={item.label}
            to={item.to}
            end
            className={({ isActive }) =>
              `flex items-center px-4 py-2.5 text-sm font-medium rounded-md transition-colors ${
                isActive
                  ? 'bg-brand-blue text-white'
                  : 'text-gray-300 hover:bg-gray-700 hover:text-white'
              }`
            }
          >
            <Icon name={item.icon as any} className="h-5 w-5 mr-3" />
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className="p-4 border-t border-gray-700">
          <div className="flex items-center">
              <div className="h-10 w-10 rounded-full bg-brand-green flex items-center justify-center font-bold">L</div>
              <div className="ml-3">
                  <p className="text-sm font-semibold">李医生</p>
                  <p className="text-xs text-gray-400">普外科 主任医师</p>
              </div>
          </div>
      </div>
    </aside>
  );
};

const Header: React.FC = () => {
  const location = useLocation();

  const getPageTitle = () => {
      if (location.pathname.startsWith('/preop')) return '术前讨论';
      if (location.pathname.startsWith('/difficult-case')) return 'MDT 记录';
      if (location.pathname.startsWith('/qc')) return '病历质控';
      if (location.pathname.startsWith('/qa')) return '自由问答';
      if (location.pathname.startsWith('/admin')) return '角色与权限管理';
      return '文书系统';
  }

  const currentDate = new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });

  return (
    <header className="h-16 bg-white border-b border-gray-200 flex-shrink-0 z-10">
        <div className="flex items-center justify-between px-6 h-full">
            <div className="flex items-baseline space-x-4">
                <h1 className="text-xl font-bold text-gray-800">{getPageTitle()}</h1>
                <div className="text-sm text-gray-500">
                    <span>病例号: HD-2025-9804</span>
                    <span className="mx-2" aria-hidden="true">|</span>
                    <span>{currentDate}</span>
                </div>
            </div>
            <div className="flex items-center space-x-1">
                <div className="relative group">
                  <button title="导出文书" className="p-2 rounded-full hover:bg-gray-100 text-gray-600">
                      <Icon name="download" className="h-5 w-5" />
                  </button>
                  <div className="hidden group-hover:block absolute right-0 mt-2 bg-white border rounded-md shadow-lg z-20 min-w-[140px]">
                    <button onClick={() => emitExport('export:markdown')} className="block w-full text-left px-4 py-2 text-sm hover:bg-gray-50">导出 Markdown 文书</button>
                    <button onClick={() => emitExport('export:word')} className="block w-full text-left px-4 py-2 text-sm hover:bg-gray-50">导出 Word 文书</button>
                    <button onClick={() => emitExport('export:pdf')} className="block w-full text-left px-4 py-2 text-sm hover:bg-gray-50">导出/打印 PDF</button>
                    <button onClick={() => emitExport('export:json')} className="block w-full text-left px-4 py-2 text-sm hover:bg-gray-50">导出结构化 JSON</button>
                  </div>
                </div>
                 <button title="打印归档" onClick={() => emitExport('export:pdf')} className="p-2 rounded-full hover:bg-gray-100 text-gray-600">
                    <Icon name="printer" className="h-5 w-5" />
                </button>
                 <button title="系统设置" className="p-2 rounded-full hover:bg-gray-100 text-gray-500">
                    <Icon name="settings" className="h-5 w-5" />
                </button>
                 <button title="使用说明" className="p-2 rounded-full hover:bg-gray-100 text-gray-500">
                    <Icon name="helpCircle" className="h-5 w-5" />
                </button>
            </div>
        </div>
    </header>
  );
};

export default App;
