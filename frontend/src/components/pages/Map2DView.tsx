import React from 'react';
import { Sliders, MapPin, Layers, Calendar, Hourglass, Clock, Play, Info } from 'lucide-react';
import { CandidateSite } from '../../types';
import { assetUrl } from '../../services/assetUrl';

interface Map2DViewProps {
  candidates: CandidateSite[];
  selectedSite: CandidateSite | null;
  onSelectSite: (siteId: string) => void;
  onSwitchTo3D: () => void;
}

export const Map2DView: React.FC<Map2DViewProps> = ({
  candidates,
  selectedSite,
  onSelectSite,
  onSwitchTo3D,
}) => {
  const currentSite = selectedSite || candidates[0];

  return (
    <div className="relative w-full h-[calc(100vh-62px)] bg-space-950 p-4 flex gap-4 overflow-hidden">
      {/* Left Config Panel */}
      <div className="w-80 glass-panel rounded-2xl p-4 flex flex-col gap-4 border border-nasa-border/40 shadow-2xl flex-shrink-0 text-xs">
        <div className="flex items-center gap-2 border-b border-nasa-border/20 pb-3">
          <Sliders className="w-4 h-4 text-nasa-blue" />
          <h2 className="text-sm font-semibold text-white">Thiết lập bản đồ</h2>
        </div>

        <div className="space-y-3.5">
          <div>
            <label className="flex items-center gap-1.5 text-slate-300 font-medium mb-1.5">
              <MapPin className="w-3.5 h-3.5 text-nasa-blue" />
              <span>Địa điểm</span>
            </label>
            <select
              value={currentSite?.site_id}
              onChange={(e) => onSelectSite(e.target.value)}
              className="w-full bg-space-900 border border-nasa-border/40 rounded-xl px-3 py-2 text-white font-medium"
            >
              {candidates.map((c) => (
                <option key={c.site_id} value={c.site_id}>
                  {c.displayName} ({c.site_id})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-slate-300 font-medium mb-1.5">
              <Layers className="w-3.5 h-3.5 text-nasa-blue" />
              <span>Lớp bản đồ</span>
            </label>
            <select className="w-full bg-space-900 border border-nasa-border/40 rounded-xl px-3 py-2 text-white font-medium">
              <option>LROC (nền) + LOLA DEM (độ cao)</option>
              <option>LOLA Slope (độ dốc)</option>
              <option>Riley TRI (độ gồ ghề)</option>
              <option>Chỉ LROC ảnh quang học</option>
            </select>
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-slate-300 font-medium mb-1.5">
              <Calendar className="w-3.5 h-3.5 text-nasa-blue" />
              <span>Ngày bắt đầu nhiệm vụ</span>
            </label>
            <input
              type="text"
              readOnly
              value="21/11/2026 00:00 UTC"
              className="w-full bg-space-900 border border-nasa-border/40 rounded-xl px-3 py-2 text-white font-medium"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-slate-300 font-medium mb-1.5">
              <Hourglass className="w-3.5 h-3.5 text-nasa-blue" />
              <span>Thời gian nhiệm vụ</span>
            </label>
            <input
              type="text"
              readOnly
              value="7 ngày (168 giờ)"
              className="w-full bg-space-900 border border-nasa-border/40 rounded-xl px-3 py-2 text-white font-medium"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-slate-300 font-medium mb-1.5">
              <Clock className="w-3.5 h-3.5 text-nasa-blue" />
              <span>Bước thời gian</span>
            </label>
            <input
              type="text"
              readOnly
              value="30 phút"
              className="w-full bg-space-900 border border-nasa-border/40 rounded-xl px-3 py-2 text-white font-medium"
            />
          </div>

          <button
            onClick={onSwitchTo3D}
            className="w-full mt-2 bg-gradient-to-r from-nasa-blue to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white font-semibold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-blue-600/30"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Xem địa hình 3D</span>
          </button>
        </div>
      </div>

      {/* Center 2D Map View */}
      <div className="flex-1 glass-panel rounded-2xl p-4 flex flex-col relative border border-nasa-border/40 overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-sm text-white">Bản đồ 2D — Vùng cực Nam Mặt Trăng</span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="flex items-center gap-1 text-nasa-green">
              <span className="w-2.5 h-2.5 rounded-full bg-nasa-green inline-block" /> Điểm dẫn đầu (MCDA)
            </span>
            <span className="flex items-center gap-1 text-amber-400">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" /> Ứng viên khác
            </span>
          </div>
        </div>

        {/* 2D Canvas / Map Container */}
        <div className="flex-1 relative flex items-center justify-center bg-black/60 rounded-xl overflow-hidden border border-nasa-border/20">
          <img
            src={assetUrl('data/elevation_colormap.jpg')}
            alt="LOLA DEM 2D Map"
            className="max-h-full max-w-full object-contain rounded-lg filter contrast-125"
          />

          {/* Polar stereographic grid overlay */}
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            {/* Concentric rings */}
            <div className="w-[85%] h-[85%] rounded-full border border-sky-400/30 relative flex items-center justify-center">
              <span className="absolute top-2 text-[10px] text-sky-300 font-mono">88°S</span>
              <div className="w-[65%] h-[65%] rounded-full border border-sky-400/40 relative flex items-center justify-center">
                <span className="absolute top-2 text-[10px] text-sky-300 font-mono">89°S</span>
                <div className="w-[35%] h-[35%] rounded-full border border-sky-400/50 relative flex items-center justify-center">
                  <span className="absolute top-1 text-[9px] text-sky-300 font-mono">89,5°S</span>
                  <div className="text-white text-xs font-bold font-mono">+ Cực Nam (90°S)</div>
                </div>
              </div>
            </div>

            {/* Cardinal bearings */}
            <span className="absolute top-3 text-xs text-slate-300 font-mono">180°E</span>
            <span className="absolute bottom-3 text-xs text-slate-300 font-mono">0°</span>
            <span className="absolute left-4 text-xs text-slate-300 font-mono">90°W</span>
            <span className="absolute right-4 text-xs text-slate-300 font-mono">90°E</span>

            {/* Candidate Markers Overlaid */}
            {candidates.map((c) => {
              const isSelected = c.site_id === currentSite?.site_id;
              // Map from bounds [-9000..7000] to percentage
              const leftPct = ((c.x_m! - (-9000)) / 16000) * 80 + 10;
              const topPct = ((1000 - c.y_m!) / 16000) * 80 + 10;

              return (
                <div
                  key={c.site_id}
                  style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                  className="absolute pointer-events-auto cursor-pointer -translate-x-1/2 -translate-y-1/2 transition-transform hover:scale-125"
                  onClick={() => onSelectSite(c.site_id)}
                >
                  <div className={`px-2 py-0.5 rounded font-extrabold text-[11px] shadow-lg ${
                    isSelected
                      ? 'bg-nasa-green text-black border border-green-300 scale-110 shadow-green-500/50'
                      : 'bg-space-900 text-amber-300 border border-amber-400'
                  }`}>
                    {c.displayName}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Color Scale Legend */}
          <div className="absolute right-4 bottom-4 glass-panel-subtle p-2.5 rounded-xl border border-nasa-border/40 text-xs">
            <div className="text-[11px] font-semibold text-slate-200 mb-1">LOLA DEM (độ cao)</div>
            <div className="w-36 h-2 rounded bg-gradient-to-r from-blue-900 via-cyan-400 via-yellow-400 to-orange-600 mb-1" />
            <div className="flex justify-between text-[10px] text-slate-400 font-mono">
              <span>-2.848m</span>
              <span>0m</span>
              <span>+1.805m</span>
            </div>
          </div>
        </div>

        <div className="mt-2 text-[11px] text-slate-400 flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-nasa-blue" />
          <span>Lưu ý: Trang này dùng để lựa chọn và định vị các địa điểm tiềm năng tại vùng cực Nam Mặt Trăng.</span>
        </div>
      </div>

      {/* Right Info Card */}
      <div className="w-72 glass-panel rounded-2xl p-4 flex flex-col gap-3.5 border border-nasa-border/40 shadow-2xl flex-shrink-0 text-xs">
        <div className="border-b border-nasa-border/20 pb-3">
          <span className="text-slate-400 text-xs">Thông tin điểm: </span>
          <span className="text-base font-extrabold text-nasa-green">{currentSite?.displayName}</span>
        </div>

        <div className="space-y-3">
          <div className="flex justify-between items-center py-1 border-b border-nasa-border/10">
            <span className="text-slate-400">Tọa độ</span>
            <span className="font-mono text-white">
              {currentSite?.latitude_deg.toFixed(2)}°S, {currentSite?.longitude_deg.toFixed(2)}°E
            </span>
          </div>

          <div className="flex justify-between items-center py-1 border-b border-nasa-border/10">
            <span className="text-slate-400">Cao độ</span>
            <span className="font-mono text-white">{currentSite?.height_m.toFixed(1)} m</span>
          </div>

          <div className="flex justify-between items-center py-1 border-b border-nasa-border/10">
            <span className="text-slate-400">Slope max</span>
            <span className="font-mono text-white font-bold">{currentSite?.slope_max_deg?.toFixed(3)}°</span>
          </div>

          <div className="flex justify-between items-center py-1 border-b border-nasa-border/10">
            <span className="text-slate-400">TRI (Riley)</span>
            <span className="font-mono text-white font-bold">{currentSite?.tri_value.toFixed(4)}</span>
          </div>

          <div className="flex justify-between items-center py-1 border-b border-nasa-border/10">
            <span className="text-slate-400">Chiếu sáng</span>
            <span className="font-mono text-amber-400 font-bold">100%</span>
          </div>

          <div className="flex justify-between items-center py-1">
            <span className="text-slate-400">Earth LOS</span>
            <span className="font-mono text-cyan-400 font-bold">100%</span>
          </div>
        </div>

        <div className="mt-auto p-2.5 rounded-xl bg-space-900/80 border border-nasa-border/30 text-[11px] text-slate-400">
          <span className="text-nasa-blue font-semibold">Nguồn dữ liệu: </span>
          LOLA 5m/pixel GeoTIFF từ NASA PDS Geosciences Node.
        </div>
      </div>
    </div>
  );
};
