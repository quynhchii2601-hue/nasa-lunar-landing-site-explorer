import React from 'react';
import { 
  Layers, 
  X, 
  Eye, 
  EyeOff, 
  CheckCircle2, 
  AlertCircle, 
  Info, 
  Sliders,
  ExternalLink
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export const DataLayersModal: React.FC = () => {
  const { 
    isDataLayersOpen, 
    setIsDataLayersOpen, 
    gisLayers, 
    toggleGisLayer, 
    setGisLayerOpacity 
  } = useAppStore();

  if (!isDataLayersOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-space-950/80 backdrop-blur-md">
      <div className="relative w-full max-w-3xl max-h-[85vh] bg-space-950 rounded-2xl border border-cyan-500/30 shadow-2xl shadow-cyan-950/80 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-4 px-6 border-b border-cyan-500/20 flex items-center justify-between bg-space-900/60">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-cyan-950/80 border border-cyan-500/30 text-cyan-400">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-wide">
                Quản lý Lớp Dữ liệu Không gian (GIS Layer Manager)
              </h2>
              <p className="text-xs text-slate-400">
                8 lớp bản đồ chuẩn hóa theo hệ tọa độ Mặt Trăng (GCS_Moon_2000 / Polar Stereographic)
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsDataLayersOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-space-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Layer List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3.5">
          {gisLayers.map((layer) => (
            <div
              key={layer.id}
              className={`p-3.5 rounded-xl border transition-all duration-200 ${
                layer.enabled
                  ? 'bg-space-900/90 border-cyan-500/40 shadow-lg shadow-cyan-950/40'
                  : 'bg-space-950/60 border-slate-800 text-slate-400 opacity-70'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                {/* Title and details */}
                <div className="flex-1">
                  <div className="flex items-center gap-2.5 mb-1">
                    <span className="font-semibold text-sm text-white">
                      {layer.name}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-space-800 border border-cyan-500/20 text-cyan-300">
                      {layer.category}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-space-800 border border-slate-700 text-slate-300">
                      {layer.format}
                    </span>
                  </div>

                  <div className="text-xs text-slate-300 space-y-0.5">
                    <div>
                      <span className="text-slate-400">Đơn vị / Nguồn:</span>{' '}
                      <span className="font-medium text-slate-200">{layer.provider}</span>
                      {' · '}
                      <span className="text-slate-400">Độ phân giải:</span>{' '}
                      <span className="font-mono text-cyan-300">{layer.resolution}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Hệ quy chiếu (CRS):</span>{' '}
                      <span className="font-mono text-[11px] text-slate-300">{layer.crs}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Phạm vi phủ sóng:</span>{' '}
                      <span className="text-slate-300">{layer.coverage}</span>
                    </div>
                  </div>

                  {/* Scientific verification note */}
                  <div className="mt-2 text-[11px] flex items-center gap-1.5 text-slate-300">
                    {layer.isVerified ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                    )}
                    <span className={layer.isVerified ? 'text-emerald-300' : 'text-amber-300'}>
                      {layer.verificationNote}
                    </span>
                  </div>
                </div>

                {/* Controls: Toggle & Opacity */}
                <div className="flex flex-col items-end gap-2.5 min-w-[140px]">
                  <button
                    onClick={() => toggleGisLayer(layer.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      layer.enabled
                        ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30'
                        : 'bg-space-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {layer.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{layer.enabled ? 'Đang bật' : 'Đang ẩn'}</span>
                  </button>

                  {layer.enabled && (
                    <div className="w-full flex items-center gap-2 text-[11px]">
                      <span className="text-slate-400">Độ mờ:</span>
                      <input
                        type="range"
                        min={0.1}
                        max={1.0}
                        step={0.05}
                        value={layer.opacity}
                        onChange={(e) => setGisLayerOpacity(layer.id, parseFloat(e.target.value))}
                        className="w-20 h-1 bg-space-800 rounded appearance-none accent-cyan-400"
                      />
                      <span className="font-mono text-cyan-300 w-8 text-right">
                        {Math.round(layer.opacity * 100)}%
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="p-4 px-6 border-t border-cyan-500/20 bg-space-900/40 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-cyan-400" />
            <span>Dữ liệu tuân thủ chuẩn NASA PDS Cartographic and Coordinate Systems.</span>
          </div>

          <button
            onClick={() => setIsDataLayersOpen(false)}
            className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold shadow-md shadow-cyan-600/30 transition-colors"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
