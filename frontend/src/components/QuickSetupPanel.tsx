import React, { useState } from 'react';
import { Sliders, MapPin, Calendar, Hourglass, Clock, Play, ChevronLeft, ChevronRight, Layers, Eye, Mountain } from 'lucide-react';
import { CandidateSite } from '../types';

interface QuickSetupPanelProps {
  candidates: CandidateSite[];
  selectedSiteId: string;
  onSelectSite: (siteId: string) => void;
  landingTimeUtc: string;
  onSelectTime: (utc: string) => void;
  missionDuration: number;
  onSelectDuration: (hours: number) => void;
  timeStep: number;
  onSelectTimeStep: (mins: number) => void;
  terrainLayer: 'lroc' | 'elevation';
  onSelectLayer: (layer: 'lroc' | 'elevation') => void;
  verticalExaggeration: number;
  onSelectExaggeration: (factor: number) => void;
  showLabels: boolean;
  onToggleLabels: () => void;
  onRunAnalysis: () => void;
}

export const QuickSetupPanel: React.FC<QuickSetupPanelProps> = ({
  candidates,
  selectedSiteId,
  onSelectSite,
  landingTimeUtc,
  onSelectTime,
  missionDuration,
  onSelectDuration,
  timeStep,
  onSelectTimeStep,
  terrainLayer,
  onSelectLayer,
  verticalExaggeration,
  onSelectExaggeration,
  showLabels,
  onToggleLabels,
  onRunAnalysis,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);

  const availableDates = [
    { label: '21/11/2026 00:00 UTC (Tối ưu)', value: '2026-11-21T00:00:00Z' },
    { label: '22/11/2026 00:00 UTC', value: '2026-11-22T00:00:00Z' },
    { label: '23/11/2026 00:00 UTC', value: '2026-11-23T00:00:00Z' },
    { label: '20/11/2026 00:00 UTC', value: '2026-11-20T00:00:00Z' },
    { label: '19/11/2026 00:00 UTC', value: '2026-11-19T00:00:00Z' },
  ];

  return (
    <div
      className={`absolute left-4 top-20 z-20 transition-all duration-300 ease-in-out ${
        isCollapsed ? '-translate-x-[calc(100%-2.5rem)]' : 'translate-x-0'
      }`}
    >
      <div className="relative flex">
        {/* Main Panel Content */}
        <div className="w-80 glass-panel rounded-2xl p-4 text-white shadow-2xl flex flex-col gap-3.5 border border-nasa-border/40">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-nasa-border/20 pb-2.5">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-nasa-blue" />
              <h2 className="text-sm font-semibold tracking-wide text-slate-100">
                Thiết lập phân tích nhanh
              </h2>
            </div>
          </div>

          {/* Form fields */}
          <div className="space-y-3 text-xs">
            {/* Site selector */}
            <div>
              <label className="flex items-center gap-1.5 text-slate-300 font-medium mb-1">
                <MapPin className="w-3.5 h-3.5 text-nasa-blue" />
                <span>Địa điểm</span>
              </label>
              <select
                value={selectedSiteId}
                onChange={(e) => onSelectSite(e.target.value)}
                className="w-full bg-space-900/90 border border-nasa-border/40 rounded-xl px-3 py-2 text-white font-medium focus:outline-none focus:border-nasa-blue transition-colors cursor-pointer"
              >
                {candidates.map((c) => (
                  <option key={c.site_id} value={c.site_id} className="bg-space-900 text-white">
                    {c.displayName} ({c.site_id})
                  </option>
                ))}
              </select>
            </div>

            {/* Start date */}
            <div>
              <label className="flex items-center gap-1.5 text-slate-300 font-medium mb-1">
                <Calendar className="w-3.5 h-3.5 text-nasa-blue" />
                <span>Ngày bắt đầu nhiệm vụ</span>
              </label>
              <select
                value={landingTimeUtc}
                onChange={(e) => onSelectTime(e.target.value)}
                className="w-full bg-space-900/90 border border-nasa-border/40 rounded-xl px-3 py-2 text-white font-medium focus:outline-none focus:border-nasa-blue transition-colors cursor-pointer"
              >
                {availableDates.map((d) => (
                  <option key={d.value} value={d.value} className="bg-space-900 text-white">
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Mission duration */}
            <div>
              <label className="flex items-center gap-1.5 text-slate-300 font-medium mb-1">
                <Hourglass className="w-3.5 h-3.5 text-nasa-blue" />
                <span>Thời gian nhiệm vụ</span>
              </label>
              <select
                value={missionDuration}
                onChange={(e) => onSelectDuration(Number(e.target.value))}
                className="w-full bg-space-900/90 border border-nasa-border/40 rounded-xl px-3 py-2 text-white font-medium focus:outline-none focus:border-nasa-blue transition-colors cursor-pointer"
              >
                <option value={168} className="bg-space-900 text-white">7 ngày (168 giờ)</option>
                <option value={72} className="bg-space-900 text-white">3 ngày (72 giờ)</option>
                <option value={336} className="bg-space-900 text-white">14 ngày (336 giờ)</option>
              </select>
            </div>

            {/* Time step */}
            <div>
              <label className="flex items-center gap-1.5 text-slate-300 font-medium mb-1">
                <Clock className="w-3.5 h-3.5 text-nasa-blue" />
                <span>Bước thời gian</span>
              </label>
              <select
                value={timeStep}
                onChange={(e) => onSelectTimeStep(Number(e.target.value))}
                className="w-full bg-space-900/90 border border-nasa-border/40 rounded-xl px-3 py-2 text-white font-medium focus:outline-none focus:border-nasa-blue transition-colors cursor-pointer"
              >
                <option value={30} className="bg-space-900 text-white">30 phút</option>
                <option value={60} className="bg-space-900 text-white">60 phút</option>
                <option value={15} className="bg-space-900 text-white">15 phút</option>
              </select>
            </div>

            {/* Layer & Display Toggles */}
            <div className="pt-2 border-t border-nasa-border/20 space-y-2.5">
              {/* Texture Layer Selector */}
              <div>
                <span className="flex items-center gap-1.5 text-slate-300 text-[11px] mb-1 font-medium">
                  <Layers className="w-3 h-3 text-nasa-blue" /> Lớp bề mặt Mặt Trăng
                </span>
                <div className="grid grid-cols-2 gap-1 bg-space-900 p-0.5 rounded-xl border border-nasa-border/30">
                  <button
                    onClick={() => onSelectLayer('lroc')}
                    className={`py-1 rounded-lg text-[10px] font-semibold transition-all ${
                      terrainLayer === 'lroc'
                        ? 'bg-nasa-blue text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    🌑 Lunar Real (LROC)
                  </button>
                  <button
                    onClick={() => onSelectLayer('elevation')}
                    className={`py-1 rounded-lg text-[10px] font-semibold transition-all ${
                      terrainLayer === 'elevation'
                        ? 'bg-nasa-blue text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    🌈 Bản đồ nhiệt
                  </button>
                </div>
              </div>

              {/* Vertical Exaggeration */}
              <div>
                <div className="flex justify-between items-center text-[11px] mb-1">
                  <span className="flex items-center gap-1.5 text-slate-300 font-medium">
                    <Mountain className="w-3 h-3 text-nasa-blue" /> Phóng đại đứng
                  </span>
                  <span className="text-nasa-cyan font-mono font-bold">{verticalExaggeration.toFixed(1)}×</span>
                </div>
                <div className="grid grid-cols-3 gap-1 bg-space-900 p-0.5 rounded-xl border border-nasa-border/30">
                  {[1.0, 1.5, 2.0].map((factor) => (
                    <button
                      key={factor}
                      onClick={() => onSelectExaggeration(factor)}
                      className={`py-1 rounded-lg text-[10px] font-semibold transition-all ${
                        verticalExaggeration === factor
                          ? 'bg-nasa-blue text-white shadow-sm'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {factor === 1.0 ? '1.0× (1:1)' : `${factor.toFixed(1)}×`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Labels Toggle */}
              <div className="flex items-center justify-between pt-0.5">
                <span className="flex items-center gap-1.5 text-slate-400 text-[11px]">
                  <Eye className="w-3 h-3 text-nasa-blue" /> Nhãn địa danh
                </span>
                <button
                  onClick={onToggleLabels}
                  className={`px-2.5 py-0.5 rounded-lg text-[10px] font-medium transition-colors border ${
                    showLabels
                      ? 'bg-nasa-blue/20 text-nasa-blue border-nasa-blue/50'
                      : 'bg-space-900 text-slate-400 border-nasa-border/30'
                  }`}
                >
                  {showLabels ? 'Đang bật' : 'Tắt'}
                </button>
              </div>
            </div>

            {/* Action button */}
            <button
              onClick={onRunAnalysis}
              className="w-full mt-2 bg-gradient-to-r from-nasa-blue to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white font-semibold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-blue-600/30 transition-all duration-200 active:scale-[0.98]"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Bắt đầu phân tích</span>
            </button>
          </div>
        </div>

        {/* Collapse toggle button */}
        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="self-center -ml-1 bg-space-800/90 hover:bg-space-700 border border-nasa-border/40 text-slate-300 hover:text-white p-1 rounded-r-lg shadow-lg backdrop-blur-md transition-colors"
          title={isCollapsed ? 'Mở thiết lập' : 'Thu gọn'}
        >
          {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
};
