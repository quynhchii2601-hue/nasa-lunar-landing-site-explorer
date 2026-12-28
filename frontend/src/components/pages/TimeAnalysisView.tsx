import React from 'react';
import { Sliders, MapPin, Calendar, Hourglass, Clock, Play, Sun, Radio, AlertTriangle } from 'lucide-react';
import { CandidateSite } from '../../types';
import { assetUrl } from '../../services/assetUrl';

interface TimeAnalysisViewProps {
  candidates: CandidateSite[];
  selectedSite: CandidateSite | null;
  onSelectSite: (siteId: string) => void;
}

export const TimeAnalysisView: React.FC<TimeAnalysisViewProps> = ({
  candidates,
  selectedSite,
  onSelectSite,
}) => {
  const currentSite = selectedSite || candidates[0];

  return (
    <div className="relative w-full h-[calc(100vh-62px)] bg-space-950 p-4 flex gap-4 overflow-hidden">
      {/* Left Config Panel */}
      <div className="w-80 glass-panel rounded-2xl p-4 flex flex-col justify-between border border-nasa-border/40 shadow-2xl flex-shrink-0 text-xs">
        <div className="space-y-4">
          <div className="flex items-center gap-2 border-b border-nasa-border/20 pb-3">
            <Sliders className="w-4 h-4 text-nasa-blue" />
            <h2 className="text-sm font-semibold text-white">Thiết lập phân tích thời gian</h2>
          </div>

          <div className="space-y-3">
            <div>
              <label className="flex items-center gap-1.5 text-slate-300 font-medium mb-1">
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
              <label className="flex items-center gap-1.5 text-slate-300 font-medium mb-1">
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
              <label className="flex items-center gap-1.5 text-slate-300 font-medium mb-1">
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
              <div className="flex gap-2">
                <label className="flex items-center gap-1 text-slate-300">
                  <input type="radio" name="step" defaultChecked className="text-nasa-blue" /> 30 phút
                </label>
                <label className="flex items-center gap-1 text-slate-400">
                  <input type="radio" name="step" className="text-nasa-blue" /> 60 phút
                </label>
                <label className="flex items-center gap-1 text-slate-400">
                  <input type="radio" name="step" className="text-nasa-blue" /> 15 phút
                </label>
              </div>
            </div>

            <button className="w-full bg-gradient-to-r from-nasa-blue to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white font-semibold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-blue-600/30">
              <Play className="w-4 h-4 fill-current" />
              <span>Chạy phân tích</span>
            </button>
          </div>
        </div>

        {/* Thumbnail candidate */}
        <div className="glass-panel-subtle rounded-xl p-2.5 border border-nasa-border/20">
          <div className="text-[11px] text-slate-300 mb-1.5">Vị trí phân tích: {currentSite?.displayName}</div>
          <div className="relative rounded-lg overflow-hidden border border-nasa-border/30 h-28 bg-black flex items-center justify-center">
            <img src={assetUrl('data/elevation_colormap.jpg')} alt="Preview" className="w-full h-full object-cover" />
            <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-nasa-green text-black font-extrabold text-[10px]">
              {currentSite?.displayName}
            </div>
            <div className="absolute bottom-1 right-2 text-[9px] text-slate-400">
              DEM (LOLA) – 5 m/pixel
            </div>
          </div>
        </div>
      </div>

      {/* Main Charts Container */}
      <div className="flex-1 glass-panel rounded-2xl p-4 flex flex-col justify-between border border-nasa-border/40 overflow-y-auto shadow-2xl text-xs space-y-4">
        {/* Title Header */}
        <div className="flex items-center justify-between border-b border-nasa-border/20 pb-2">
          <div>
            <h2 className="text-base font-bold text-white">Phân tích thời gian — {currentSite?.displayName}</h2>
            <p className="text-xs text-slate-400">
              Khoảng phân tích: 21/11/2026 00:00 – 28/11/2026 00:00 UTC (7 ngày, bước 30 phút)
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-sky-400">
              <span className="w-3 h-0.5 bg-sky-400 inline-block" /> Độ cao Mặt Trời (Sun elevation)
            </span>
            <span className="flex items-center gap-1.5 text-emerald-400">
              <span className="w-3 h-0.5 bg-emerald-400 inline-block" /> Độ cao Trái Đất (Earth elevation)
            </span>
          </div>
        </div>

        {/* Chart 1: Sun Elevation */}
        <div className="glass-panel-subtle rounded-xl p-3 border border-nasa-border/20">
          <div className="text-xs font-semibold text-slate-200 mb-2">Độ cao Mặt Trời theo thời gian</div>
          <div className="h-28 w-full relative flex items-center">
            {/* SVG Wave */}
            <svg viewBox="0 0 800 100" className="w-full h-full">
              <line x1="0" y1="50" x2="800" y2="50" stroke="#334155" strokeDasharray="4 4" />
              {/* Sinusoidal Elevation Wave */}
              <path
                d="M 0 50 Q 57 10 114 50 T 228 50 T 342 50 T 456 50 T 570 50 T 684 50 T 800 50"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2.5"
              />
              <path
                d="M 0 50 Q 57 10 114 50 T 228 50 T 342 50 T 456 50 T 570 50 T 684 50 T 800 50 L 800 50 L 0 50 Z"
                fill="url(#sunGrad)"
                opacity="0.25"
              />
              <defs>
                <linearGradient id="sunGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute left-1 top-1 text-[10px] text-slate-400 font-mono">90°</div>
            <div className="absolute left-1 top-12 text-[10px] text-slate-400 font-mono">0°</div>
            <div className="absolute left-1 bottom-1 text-[10px] text-slate-400 font-mono">-30°</div>
          </div>
          <div className="flex justify-between text-[10px] text-slate-400 font-mono mt-1 px-4">
            <span>21/11</span><span>22/11</span><span>23/11</span><span>24/11</span><span>25/11</span><span>26/11</span><span>27/11</span><span>28/11</span>
          </div>
        </div>

        {/* Chart 2: Earth Elevation */}
        <div className="glass-panel-subtle rounded-xl p-3 border border-nasa-border/20">
          <div className="text-xs font-semibold text-slate-200 mb-2">Độ cao Trái Đất theo thời gian</div>
          <div className="h-24 w-full relative flex items-center">
            <svg viewBox="0 0 800 80" className="w-full h-full">
              <line x1="0" y1="50" x2="800" y2="50" stroke="#334155" strokeDasharray="4 4" />
              <path
                d="M 0 42 Q 57 28 114 42 T 228 42 T 342 42 T 456 42 T 570 42 T 684 42 T 800 42"
                fill="none"
                stroke="#34d399"
                strokeWidth="2.5"
              />
            </svg>
            <div className="absolute left-1 top-1 text-[10px] text-slate-400 font-mono">90°</div>
            <div className="absolute left-1 top-10 text-[10px] text-slate-400 font-mono">0°</div>
          </div>
          <div className="flex justify-between text-[10px] text-slate-400 font-mono mt-1 px-4">
            <span>21/11</span><span>22/11</span><span>23/11</span><span>24/11</span><span>25/11</span><span>26/11</span><span>27/11</span><span>28/11</span>
          </div>
        </div>

        {/* Timeline State Bars */}
        <div className="glass-panel-subtle rounded-xl p-3 border border-nasa-border/20 space-y-2">
          <div className="flex justify-between items-center text-xs font-semibold text-slate-200">
            <span>Trạng thái theo thời gian (7 ngày)</span>
            <div className="flex gap-3 text-[11px] font-normal text-slate-300">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 bg-amber-400 rounded-sm inline-block" /> Chiếu sáng Mặt Trời
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 bg-sky-400 rounded-sm inline-block" /> Earth LOS
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 bg-emerald-400 rounded-sm inline-block" /> Đồng thời cả hai
              </span>
            </div>
          </div>

          <div className="space-y-1.5 pt-1">
            <div className="flex items-center gap-3">
              <span className="w-28 text-slate-400 flex items-center gap-1 text-[11px]">
                <Sun className="w-3 h-3 text-amber-400" /> Chiếu sáng
              </span>
              <div className="flex-1 h-3.5 bg-amber-400/90 rounded-sm shadow-sm" />
            </div>

            <div className="flex items-center gap-3">
              <span className="w-28 text-slate-400 flex items-center gap-1 text-[11px]">
                <Radio className="w-3 h-3 text-sky-400" /> Earth LOS
              </span>
              <div className="flex-1 h-3.5 bg-sky-400/90 rounded-sm shadow-sm" />
            </div>

            <div className="flex items-center gap-3">
              <span className="w-28 text-slate-400 flex items-center gap-1 text-[11px]">
                <span className="w-3 h-3 rounded-full bg-emerald-400 inline-block" /> Cả hai
              </span>
              <div className="flex-1 h-3.5 bg-emerald-400/90 rounded-sm shadow-sm" />
            </div>
          </div>
        </div>

        {/* Metrics Summary Strip */}
        <div className="grid grid-cols-4 gap-3">
          <div className="p-2.5 rounded-xl bg-space-900/80 border border-nasa-border/30">
            <div className="text-slate-400 text-[11px]">Tỷ lệ chiếu sáng</div>
            <div className="text-lg font-extrabold text-amber-400">100,0%</div>
            <div className="text-[10px] text-slate-500">(168,0 / 168,0 giờ)</div>
          </div>

          <div className="p-2.5 rounded-xl bg-space-900/80 border border-nasa-border/30">
            <div className="text-slate-400 text-[11px]">Tỷ lệ Earth LOS</div>
            <div className="text-lg font-extrabold text-sky-400">100,0%</div>
            <div className="text-[10px] text-slate-500">(168,0 / 168,0 giờ)</div>
          </div>

          <div className="p-2.5 rounded-xl bg-space-900/80 border border-nasa-border/30">
            <div className="text-slate-400 text-[11px]">Gián đoạn tối dài nhất</div>
            <div className="text-lg font-extrabold text-white">0 giờ 00 phút</div>
            <div className="text-[10px] text-emerald-400">(không có)</div>
          </div>

          <div className="p-2.5 rounded-xl bg-space-900/80 border border-nasa-border/30">
            <div className="text-slate-400 text-[11px]">Gián đoạn liên lạc</div>
            <div className="text-lg font-extrabold text-white">0 giờ 00 phút</div>
            <div className="text-[10px] text-emerald-400">(không có)</div>
          </div>
        </div>

        {/* Bottom Caveat Alert */}
        <div className="p-2 rounded-xl bg-amber-950/40 border border-amber-500/30 text-amber-300 text-[11px] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
          <span>
            Lưu ý: 100% khả kiến theo mẫu (lấy mẫu mỗi 30 phút) không chứng minh khả kiến liên tục giữa các thời điểm lấy mẫu. Có thể tồn tại các gián đoạn ngắn hơn 30 phút.
          </span>
        </div>
      </div>
    </div>
  );
};
