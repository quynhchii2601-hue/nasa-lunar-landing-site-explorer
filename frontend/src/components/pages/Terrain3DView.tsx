import React from 'react';
import { ImmersiveLunarExplorer } from '../ImmersiveLunarExplorer';
import { CandidateSite, EphemerisEntry, TerrainDemData } from '../../types';
import { Sliders, MapPin, Layers, Eye, Calendar, Mountain } from 'lucide-react';

interface Terrain3DViewProps {
  terrainData: TerrainDemData | null;
  candidates: CandidateSite[];
  selectedSiteId: string;
  onSelectSite: (siteId: string) => void;
  ephemeris: EphemerisEntry | null;
  landingTimeUtc?: string;
  terrainLayer: 'lroc' | 'elevation';
  onSelectLayer: (layer: 'lroc' | 'elevation') => void;
  verticalExaggeration: number;
  onSelectExaggeration: (factor: number) => void;
  showLabels: boolean;
  onToggleLabels: () => void;
}

export const Terrain3DView: React.FC<Terrain3DViewProps> = ({
  terrainData,
  candidates,
  selectedSiteId,
  onSelectSite,
  ephemeris,
  landingTimeUtc = '2026-11-21T00:00:00Z',
  terrainLayer,
  onSelectLayer,
  verticalExaggeration,
  onSelectExaggeration,
  showLabels,
  onToggleLabels,
}) => {
  const currentCandidate = candidates.find((c) => c.site_id === selectedSiteId) || candidates[0];

  return (
    <div className="relative w-full h-[calc(100vh-62px)] bg-space-950 overflow-hidden">
      {/* Center 3D Scene */}
      <ImmersiveLunarExplorer
        terrainData={terrainData}
        candidates={candidates}
        selectedSiteId={selectedSiteId}
        onSelectSite={onSelectSite}
        ephemeris={ephemeris}
        landingTimeUtc={landingTimeUtc}
        terrainLayer={terrainLayer}
        onSelectLayer={onSelectLayer}
        verticalExaggeration={verticalExaggeration}
        onSelectExaggeration={onSelectExaggeration}
        showLabels={showLabels}
        onToggleLabels={onToggleLabels}
        initialMode="SOUTH_POLE_VIEW"
      />

      {/* Left Control Panel */}
      <div className="absolute left-4 top-4 z-20 w-72 glass-panel rounded-2xl p-4 text-xs text-white border border-nasa-border/40 shadow-2xl">
        <div className="flex items-center gap-2 border-b border-nasa-border/20 pb-3 mb-3">
          <Sliders className="w-4 h-4 text-nasa-blue" />
          <h2 className="text-sm font-semibold text-white">Thiết lập hiển thị 3D</h2>
        </div>

        <div className="space-y-3">
          <div>
            <label className="flex items-center gap-1.5 text-slate-300 font-medium mb-1">
              <MapPin className="w-3.5 h-3.5 text-nasa-blue" />
              <span>Địa điểm quan sát</span>
            </label>
            <select
              value={selectedSiteId}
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
              <Layers className="w-3.5 h-3.5 text-nasa-blue" />
              <span>Lớp bề mặt Mặt Trăng</span>
            </label>
            <div className="grid grid-cols-2 gap-1.5 bg-space-900 p-1 rounded-xl border border-nasa-border/30">
              <button
                onClick={() => onSelectLayer('lroc')}
                className={`py-1.5 rounded-lg text-xs font-medium ${
                  terrainLayer === 'lroc' ? 'bg-nasa-blue text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                🌑 LROC thật
              </button>
              <button
                onClick={() => onSelectLayer('elevation')}
                className={`py-1.5 rounded-lg text-xs font-medium ${
                  terrainLayer === 'elevation' ? 'bg-nasa-blue text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                🌈 Thang cao độ
              </button>
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center text-slate-300 font-medium mb-1">
              <span className="flex items-center gap-1.5">
                <Mountain className="w-3.5 h-3.5 text-nasa-blue" />
                <span>Phóng đại đứng</span>
              </span>
              <span className="text-nasa-cyan font-mono font-bold">{verticalExaggeration.toFixed(1)}×</span>
            </div>
            <div className="grid grid-cols-3 gap-1 bg-space-900 p-1 rounded-xl border border-nasa-border/30">
              {[1.0, 1.5, 2.0].map((f) => (
                <button
                  key={f}
                  onClick={() => onSelectExaggeration(f)}
                  className={`py-1 rounded-lg text-xs font-medium ${
                    verticalExaggeration === f ? 'bg-nasa-blue text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {f === 1.0 ? '1.0× (1:1)' : `${f.toFixed(1)}×`}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="flex items-center gap-1.5 text-slate-300">
              <Eye className="w-3.5 h-3.5 text-nasa-blue" />
              <span>Nhãn địa hình & hành tinh</span>
            </span>
            <button
              onClick={onToggleLabels}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${
                showLabels ? 'bg-nasa-blue/20 text-nasa-blue border-nasa-blue/50' : 'bg-space-900 text-slate-400 border-nasa-border/30'
              }`}
            >
              {showLabels ? 'Đang bật' : 'Tắt'}
            </button>
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-slate-300 font-medium mb-1">
              <Calendar className="w-3.5 h-3.5 text-nasa-blue" />
              <span>Thời điểm quan sát thiên văn</span>
            </label>
            <div className="bg-space-900 border border-nasa-border/40 rounded-xl px-3 py-2 text-white font-mono">
              21/11/2026 00:00 UTC
            </div>
          </div>
        </div>
      </div>

      {/* Elevation Color Scale Legend (Bottom Right, visible only if elevation layer selected) */}
      {terrainLayer === 'elevation' && (
        <div className="absolute right-4 bottom-24 z-20 glass-panel p-3 rounded-2xl border border-nasa-border/40 text-xs">
          <div className="text-[11px] font-semibold text-slate-200 mb-1.5">Thang cao độ (m)</div>
          <div className="w-48 h-2.5 rounded bg-gradient-to-r from-blue-900 via-cyan-400 via-yellow-400 to-orange-600 mb-1" />
          <div className="flex justify-between text-[10px] text-slate-300 font-mono">
            <span>-2.848</span>
            <span>-1.250</span>
            <span>0</span>
            <span>+1.250</span>
            <span>+1.805</span>
          </div>
        </div>
      )}

      {/* Bottom Bar: Detailed Scientific Metrics */}
      <div className="absolute bottom-4 left-4 right-4 z-20 glass-panel rounded-2xl p-3 px-6 border border-nasa-border/40 shadow-2xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="text-xs text-slate-400">Địa điểm:</div>
          <div className="text-lg font-bold text-nasa-green">{currentCandidate?.displayName}</div>
        </div>

        <div className="flex items-center gap-2">
          <div className="text-xs text-slate-400">Cao độ:</div>
          <div className="text-base font-bold text-white font-mono">{currentCandidate?.height_m.toFixed(1)} m</div>
        </div>

        <div className="flex items-center gap-2">
          <div className="text-xs text-slate-400">Slope max:</div>
          <div className="text-base font-bold text-white font-mono">{currentCandidate?.slope_max_deg?.toFixed(3)}°</div>
        </div>

        <div className="flex items-center gap-2">
          <div className="text-xs text-slate-400">TRI:</div>
          <div className="text-base font-bold text-white font-mono">{currentCandidate?.tri_value.toFixed(4)}</div>
        </div>

        <div className="flex items-center gap-2">
          <div className="text-xs text-slate-400">Góc tới ánh sáng:</div>
          <div className="text-base font-bold text-amber-400 font-mono">85,33°</div>
        </div>

        <div className="flex items-center gap-2">
          <div className="text-xs text-slate-400">Dữ liệu:</div>
          <div className="text-xs font-semibold text-white px-2 py-0.5 rounded bg-blue-900/60 border border-blue-500/30">
            NASA / JPL (LOLA, LROC, PGDA)
          </div>
        </div>
      </div>
    </div>
  );
};
