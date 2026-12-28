import React from 'react';
import { 
  Globe2, 
  BarChart3, 
  Scale, 
  Layers, 
  Settings, 
  Database,
  Calendar,
  Compass,
  Search,
  Sparkles
} from 'lucide-react';
import { useAppStore, AppPage } from '../store/useAppStore';

export const Header: React.FC = () => {
  const { 
    currentPage, 
    setCurrentPage, 
    setIsDataLayersOpen, 
    setIsSettingsOpen,
    useLiveMoonTrek
  } = useAppStore();

  const navItems: { id: AppPage; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: '1. Trang chủ (Bản đồ 3D)', icon: <Compass className="w-4 h-4 text-cyan-400" /> },
    { id: 'planner', label: '2. Tìm kiếm (Thời gian & Ánh sáng)', icon: <Search className="w-4 h-4 text-amber-400" /> },
    { id: 'analysis', label: '3. Phân tích khoa học', icon: <BarChart3 className="w-4 h-4 text-blue-400" /> },
    { id: 'compare', label: '4. So sánh bãi đáp', icon: <Scale className="w-4 h-4 text-purple-400" /> },
    { id: 'data', label: '5. Nguồn dữ liệu', icon: <Database className="w-4 h-4 text-teal-400" /> },
  ];

  return (
    <header className="relative z-30 w-full bg-space-950/95 backdrop-blur-md border-b border-cyan-500/20 px-3 md:px-5 py-2 flex items-center justify-between gap-3 shadow-xl shadow-space-950/80">
      {/* Brand & NASA Insignia Logo */}
      <div 
        onClick={() => setCurrentPage('home')}
        className="flex items-center space-x-3 cursor-pointer group"
        title="Về Trang chủ Bản đồ 3D"
      >
        <div className="relative flex items-center justify-center w-9 h-9 rounded-full bg-[#0B3D91] shadow-lg shadow-blue-900/50 border border-blue-400/40 overflow-hidden flex-shrink-0 group-hover:scale-105 transition-transform">
          <svg viewBox="0 0 100 100" className="w-full h-full">
            <circle cx="25" cy="30" r="1.5" fill="#ffffff" opacity="0.9" />
            <circle cx="75" cy="25" r="1.2" fill="#ffffff" opacity="0.8" />
            <circle cx="35" cy="75" r="1.5" fill="#ffffff" opacity="0.7" />
            <circle cx="80" cy="70" r="1.2" fill="#ffffff" opacity="0.9" />
            <circle cx="65" cy="40" r="1" fill="#ffffff" opacity="0.6" />
            <circle cx="20" cy="60" r="1.2" fill="#ffffff" opacity="0.7" />
            <path d="M12 58 L50 22 L88 78 L72 78 L50 42 L28 78 Z" fill="#FC3D21" opacity="0.95" />
            <ellipse cx="50" cy="50" rx="42" ry="22" fill="none" stroke="#FFFFFF" strokeWidth="2" transform="rotate(-25 50 50)" opacity="0.8" />
            <text x="50" y="56" textAnchor="middle" fill="#FFFFFF" fontSize="22" fontWeight="bold" fontFamily="sans-serif" letterSpacing="1.5">NASA</text>
          </svg>
        </div>

        <div className="flex flex-col">
          <div className="flex items-center gap-2">
            <h1 className="text-sm md:text-base font-bold tracking-tight text-white flex items-center gap-1.5">
              <span>Lunar South Pole Explorer</span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-cyan-950/80 border border-cyan-500/40 text-cyan-300 hidden sm:inline-block">
                Artemis III
              </span>
            </h1>
          </div>
          <p className="text-[10px] text-slate-400 font-normal hidden lg:block">
            Khám phá & Hỗ trợ ra quyết định bãi đáp Cực Nam Mặt Trăng
          </p>
        </div>
      </div>

      {/* Main Navigation Tabs */}
      <nav className="flex items-center gap-1 bg-space-900/90 p-1 rounded-xl border border-cyan-500/20 overflow-x-auto max-w-full">
        {navItems.map((item) => {
          const isActive = currentPage === item.id || (item.id === 'home' && currentPage === 'explorer');
          return (
            <button
              key={item.id}
              onClick={() => setCurrentPage(item.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow-lg shadow-cyan-500/25 border border-cyan-400/40 font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-space-800'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Right Controls */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setIsDataLayersOpen(true)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-space-900 hover:bg-space-800 text-slate-300 hover:text-white border border-cyan-500/30 text-xs transition-colors cursor-pointer"
          title="Bật/tắt các lớp bản đồ dữ liệu NASA"
        >
          <Layers className="w-4 h-4 text-cyan-400" />
          <span className="hidden md:inline">Lớp bản đồ</span>
        </button>

        <button
          onClick={() => setIsSettingsOpen(true)}
          className="p-1.5 rounded-lg bg-space-900 hover:bg-space-800 text-slate-400 hover:text-white border border-cyan-500/20 transition-colors cursor-pointer"
          title="Cài đặt hệ thống"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
