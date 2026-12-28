import React from 'react';
import { 
  Settings, 
  X, 
  Globe2, 
  Cpu, 
  Clock, 
  Sliders, 
  HelpCircle, 
  RotateCcw,
  ShieldAlert
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export const SettingsModal: React.FC = () => {
  const {
    isSettingsOpen,
    setIsSettingsOpen,
    useLiveMoonTrek,
    setUseLiveMoonTrek,
    timeDisplayMode,
    setTimeDisplayMode,
    verticalExaggeration,
    setVerticalExaggeration,
    viewMode,
    setViewMode,
  } = useAppStore();

  if (!isSettingsOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-space-950/80 backdrop-blur-md">
      <div className="relative w-full max-w-xl bg-space-950 rounded-2xl border border-cyan-500/30 shadow-2xl shadow-cyan-950/80 flex flex-col overflow-hidden text-xs text-slate-200">
        {/* Header */}
        <div className="p-4 px-6 border-b border-cyan-500/20 flex items-center justify-between bg-space-900/60">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-cyan-950/80 border border-cyan-500/30 text-cyan-400">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-wide">
                Thiết lập hệ thống & Engine 3D
              </h2>
              <p className="text-[11px] text-slate-400">
                Tùy chỉnh thông số hiển thị, trắc địa và nguồn dữ liệu NASA
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsSettingsOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-space-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Settings Body */}
        <div className="p-6 space-y-5">
          {/* 1. 3D Geospatial Engine */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Globe2 className="w-4 h-4 text-cyan-400" />
                <span>Engine 3D Chính</span>
              </div>
              <span className="font-mono text-[10px] text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-500/30">
                ACTIVE
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              CesiumJS với Moon Ellipsoid IAU (Bán kính R = 1,737,400.0 m) đảm bảo hình học không gian và góc chiếu sáng chính xác tuyệt đối.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => setViewMode('ORBITAL_VIEW')}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  viewMode !== 'GLOBE_CESIUM'
                    ? 'bg-cyan-950/80 border-cyan-400 text-white font-semibold shadow-md'
                    : 'bg-space-900/80 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="font-medium text-xs">Immersive LOLA DEM 3D</div>
                <div className="text-[10px] text-slate-400">3 tầng không gian: Quỹ đạo → Cực Nam DEM → Bề mặt</div>
              </button>

              <button
                onClick={() => setViewMode('GLOBE_CESIUM')}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  viewMode === 'GLOBE_CESIUM'
                    ? 'bg-blue-950/80 border-blue-400 text-white font-semibold shadow-md'
                    : 'bg-space-900/80 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="font-medium text-xs">CesiumJS Moon Globe</div>
                <div className="text-[10px] text-slate-400">Moon Ellipsoid IAU & Live Moon Trek WMTS</div>
              </button>
            </div>
          </div>

          {/* 2. NASA Moon Trek WMTS Stream */}
          <div className="space-y-2 pt-3 border-t border-cyan-500/15">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-white">Nguồn Bản đồ NASA Moon Trek</div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={useLiveMoonTrek}
                  onChange={(e) => setUseLiveMoonTrek(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-space-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-600"></div>
              </label>
            </div>
            <p className="text-[11px] text-slate-400">
              Truyền phát trực tiếp từ máy chủ NASA Moon Trek (WMTS LRO_WAC_Mosaic_Global_303ppd). Nếu mất kết nối, hệ thống tự động chuyển sang bộ đệm cục bộ độ phân giải cao.
            </p>
          </div>

          {/* 3. Time Display Preference */}
          <div className="space-y-2 pt-3 border-t border-cyan-500/15">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-white">Định dạng Múi giờ</div>
              <div className="flex items-center gap-1 bg-space-900 p-1 rounded-lg border border-cyan-500/20 font-mono text-[11px]">
                <button
                  onClick={() => setTimeDisplayMode('UTC')}
                  className={`px-3 py-1 rounded-md transition-colors ${
                    timeDisplayMode === 'UTC'
                      ? 'bg-cyan-600 text-white font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  UTC
                </button>
                <button
                  onClick={() => setTimeDisplayMode('LOCAL')}
                  className={`px-3 py-1 rounded-md transition-colors ${
                    timeDisplayMode === 'LOCAL'
                      ? 'bg-cyan-600 text-white font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Local (ICT / UTC+7)
                </button>
              </div>
            </div>
            <p className="text-[11px] text-slate-400">
              UTC là chuẩn thời gian trong mọi tài liệu nhiệm vụ của NASA JPL Horizons.
            </p>
          </div>

          {/* 4. Vertical Exaggeration Default */}
          <div className="space-y-2 pt-3 border-t border-cyan-500/15">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-white">Hệ số Phóng đại Độ cao Mặc định</div>
              <div className="flex items-center gap-1 font-mono text-[11px]">
                {[1.0, 1.5, 2.0, 4.0].map((val) => (
                  <button
                    key={val}
                    onClick={() => setVerticalExaggeration(val)}
                    className={`px-2.5 py-1 rounded-lg transition-colors ${
                      verticalExaggeration === val
                        ? 'bg-cyan-600 text-white font-bold'
                        : 'bg-space-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    {val}×
                  </button>
                ))}
              </div>
            </div>
            <p className="text-[11px] text-slate-400">
              Mặc định 1.0× là tỷ lệ thật 1:1. Tùy chọn 1.5× hoặc 2.0× giúp mắt người dễ nhận biết các hố va chạm và sườn dốc vùng cực.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 px-6 border-t border-cyan-500/20 bg-space-900/40 flex items-center justify-end gap-3">
          <button
            onClick={() => setIsSettingsOpen(false)}
            className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold shadow-md shadow-cyan-600/30 transition-colors text-xs"
          >
            Áp dụng & Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
