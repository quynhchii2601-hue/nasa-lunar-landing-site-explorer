import React from 'react';
import { Mountain, Sun, Radio, TrendingDown, Info, AlertTriangle } from 'lucide-react';
import { CandidateSite } from '../types';

interface QuickSummaryBarProps {
  selectedCandidate: CandidateSite | null;
}

export const QuickSummaryBar: React.FC<QuickSummaryBarProps> = ({ selectedCandidate }) => {
  if (!selectedCandidate) return null;

  // Scientific data from candidate & Phase 3.1 conditional results
  const displayName = selectedCandidate.displayName || 'C86';
  const slopeMax = selectedCandidate.slope_max_deg !== undefined
    ? selectedCandidate.slope_max_deg.toFixed(3).replace('.', ',') + '°'
    : selectedCandidate.slope_deg.toFixed(3).replace('.', ',') + '°';

  const ranking = selectedCandidate.ranking_sample;
  const sunRatio = ranking ? `${ranking.sun_ratio_pct.toFixed(0)}%` : '100%';
  const earthRatio = ranking ? `${ranking.earth_ratio_pct.toFixed(0)}%` : '100%';

  return (
    <div className="absolute bottom-3 left-4 right-4 z-20 flex flex-col gap-1.5">
      {/* 5-Card Metric Summary Bar */}
      <div className="glass-panel rounded-2xl p-3 px-5 border border-nasa-border/40 shadow-2xl flex flex-wrap items-center justify-between gap-4">
        {/* Metric 1: Featured Candidate */}
        <div className="flex items-center gap-3 pr-4 border-r border-nasa-border/20">
          <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-nasa-green">
            <Mountain className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-400">Ứng viên nổi bật</div>
            <div className="text-xl font-extrabold text-nasa-green tracking-wide">
              {displayName}
            </div>
          </div>
        </div>

        {/* Metric 2: Solar Illumination */}
        <div className="flex items-center gap-3 pr-4 border-r border-nasa-border/20">
          <div className="w-10 h-10 rounded-full bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-400">
            <Sun className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-400">Chiếu sáng</div>
            <div className="text-xl font-extrabold text-white tracking-wide">
              {sunRatio}
            </div>
            <div className="text-[10px] text-slate-400">(trong thời gian nhiệm vụ)</div>
          </div>
        </div>

        {/* Metric 3: Earth LOS */}
        <div className="flex items-center gap-3 pr-4 border-r border-nasa-border/20">
          <div className="w-10 h-10 rounded-full bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-400">
            <Radio className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-400">Earth LOS</div>
            <div className="text-xl font-extrabold text-white tracking-wide">
              {earthRatio}
            </div>
            <div className="text-[10px] text-slate-400">(liên lạc liên tục)</div>
          </div>
        </div>

        {/* Metric 4: Slope Max */}
        <div className="flex items-center gap-3 pr-4 border-r border-nasa-border/20">
          <div className="w-10 h-10 rounded-full bg-blue-500/20 border border-blue-400/40 flex items-center justify-center text-blue-400">
            <TrendingDown className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-400">Slope max</div>
            <div className="text-xl font-extrabold text-white tracking-wide">
              {slopeMax}
            </div>
            <div className="text-[10px] text-slate-400">TRI: {selectedCandidate.tri_value.toFixed(4).replace('.', ',')} m</div>
          </div>
        </div>

        {/* Metric 5: NASA Data Provenance */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#0B3D91] border border-blue-400/40 flex items-center justify-center overflow-hidden">
            <span className="text-[10px] font-bold text-white tracking-tighter">NASA</span>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-300">Dữ liệu: NASA / JPL</div>
            <div className="text-[10px] text-slate-400">(LOLA, LROC, PGDA)</div>
            <div className="flex items-center gap-1 mt-0.5 text-[9px] text-amber-400">
              <AlertTriangle className="w-2.5 h-2.5" />
              <span>Trần địa hình 12 km</span>
            </div>
          </div>
        </div>
      </div>

      {/* Scientific notice banner */}
      <div className="flex items-center justify-between text-[11px] text-slate-400 px-3 py-1 bg-space-900/60 rounded-lg border border-nasa-border/20">
        <div className="flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-nasa-blue flex-shrink-0" />
          <span>
            Lưu ý: Đây là trang tổng quan 3D về vùng cực Nam Mặt Trăng. Các chỉ số chi tiết, so sánh và phân tích chuyên sâu có tại các tab khác.
          </span>
        </div>
        <span className="text-[10px] text-slate-500 whitespace-nowrap ml-4">
          Hệ quy chiếu: Moon MOON_ME (DE421)
        </span>
      </div>
    </div>
  );
};
