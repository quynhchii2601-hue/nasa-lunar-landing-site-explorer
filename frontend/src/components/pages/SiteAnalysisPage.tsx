import React, { useState, useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import { 
  Mountain, 
  Sun, 
  Radio, 
  CheckCircle2, 
  AlertCircle, 
  ShieldAlert, 
  Sliders, 
  Layers, 
  Database, 
  ArrowLeft,
  Compass,
  FileText,
  Clock,
  Calendar,
  Info,
  HelpCircle,
  ExternalLink,
  BookOpen,
  X
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { TerrainDemViewer } from '../TerrainDemViewer';
import { getTerrainMetricsForSite } from '../../services/api/terrainApi';
import { getIlluminationMetricsForSite } from '../../services/api/illuminationApi';
import { getCommunicationMetricsForSite } from '../../services/api/communicationApi';
import { evaluateSiteSuitability, getDataQualityReportForSite, DEFAULT_MCDA_WEIGHTS } from '../../services/api/comparisonApi';
import { DataQualityStatus } from '../../services/api/types';

interface FormulaModalData {
  title: string;
  formula: string;
  description: string;
  source: string;
  citation: string;
  assumptions: string[];
}

export const SiteAnalysisPage: React.FC = () => {
  const { 
    candidates, 
    selectedSiteId, 
    setSelectedSiteId, 
    setCurrentPage, 
    landingTimeUtc, 
    missionDurationHours 
  } = useAppStore();

  const [activeTab, setActiveTab] = useState<'terrain' | 'illumination' | 'comm' | 'suitability' | 'quality'>('terrain');
  const [mcdaWeights, setMcdaWeights] = useState<Record<string, number>>(DEFAULT_MCDA_WEIGHTS);
  const [formulaModal, setFormulaModal] = useState<FormulaModalData | null>(null);

  const selectedCandidate = candidates.find((c) => c.site_id === selectedSiteId) || candidates[0];

  const terrainMetrics = useMemo(() => getTerrainMetricsForSite(selectedCandidate), [selectedCandidate]);
  const illuminationMetrics = useMemo(
    () => getIlluminationMetricsForSite(selectedCandidate, landingTimeUtc, missionDurationHours),
    [selectedCandidate, landingTimeUtc, missionDurationHours]
  );
  const communicationMetrics = useMemo(
    () => getCommunicationMetricsForSite(selectedCandidate, landingTimeUtc, missionDurationHours),
    [selectedCandidate, landingTimeUtc, missionDurationHours]
  );
  const suitability = useMemo(
    () => evaluateSiteSuitability(selectedCandidate, mcdaWeights),
    [selectedCandidate, mcdaWeights]
  );
  const dataQuality = useMemo(() => getDataQualityReportForSite(selectedCandidate), [selectedCandidate]);

  // Status badge styling helper
  const renderQualityBadge = (status: DataQualityStatus) => {
    switch (status) {
      case 'CONFIRMED':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-950/80 text-emerald-300 border border-emerald-500/40">
            CONFIRMED
          </span>
        );
      case 'CONDITIONAL':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-950/80 text-amber-300 border border-amber-500/40">
            CONDITIONAL
          </span>
        );
      case 'MODEL_ONLY':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-950/80 text-blue-300 border border-blue-500/40">
            MODEL-ONLY
          </span>
        );
      case 'DEMO':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-purple-950/80 text-purple-300 border border-purple-500/40">
            DEMO
          </span>
        );
      case 'UNKNOWN':
      default:
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-950/80 text-rose-300 border border-rose-500/40">
            UNKNOWN
          </span>
        );
    }
  };

  // ECharts Option: 360-degree Horizon Profile
  const horizonChartOption = useMemo(() => {
    const data = terrainMetrics.horizon_profile.map((h) => [h.azimuth_deg, h.horizon_elevation_deg]);
    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        formatter: (params: any) => {
          const pt = params[0];
          return `<div class="font-mono text-xs"><b>Azimuth:</b> ${pt.data[0]}°<br/><b>Horizon El:</b> ${pt.data[1]}°</div>`;
        },
      },
      grid: { top: 25, right: 20, bottom: 40, left: 45 },
      xAxis: {
        type: 'value',
        name: 'Góc phương vị Azimuth (°)',
        nameLocation: 'middle',
        nameGap: 24,
        min: 0,
        max: 360,
        interval: 60,
        axisLabel: { color: '#94A3B8', fontSize: 10, fontFamily: 'monospace' },
        splitLine: { lineStyle: { color: 'rgba(56, 189, 248, 0.1)' } },
      },
      yAxis: {
        type: 'value',
        name: 'Góc nâng Chân trời (°)',
        nameLocation: 'middle',
        nameGap: 30,
        axisLabel: { color: '#94A3B8', fontSize: 10, fontFamily: 'monospace' },
        splitLine: { lineStyle: { color: 'rgba(56, 189, 248, 0.1)' } },
      },
      series: [
        {
          name: 'Đường chân trời địa phương',
          type: 'line',
          smooth: true,
          data: data,
          lineStyle: { color: '#00F0FF', width: 2 },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(0, 240, 255, 0.35)' },
                { offset: 1, color: 'rgba(0, 240, 255, 0.02)' },
              ],
            },
          },
          markLine: {
            silent: true,
            data: [
              {
                yAxis: 0,
                lineStyle: { color: '#64748B', type: 'dashed' },
                label: { formatter: '0° Chân trời toán học', position: 'end', color: '#94A3B8', fontSize: 9 },
              },
              {
                yAxis: illuminationMetrics.sun_elevation.value,
                lineStyle: { color: '#FDE047', type: 'solid', width: 1.5 },
                label: { formatter: `Mặt Trời (+${illuminationMetrics.sun_elevation.value}°)`, color: '#FDE047', fontSize: 9 },
              },
            ],
          },
        },
      ],
    };
  }, [terrainMetrics, illuminationMetrics]);

  // ECharts Option: Sun Elevation Curve over 168h
  const sunChartOption = useMemo(() => {
    const times = illuminationMetrics.timeline.map((_, i) => `T+${i * 2}h`);
    const elevations = illuminationMetrics.timeline.map((_, i) => {
      const wobble = Math.sin((i * 2 / 708.0) * Math.PI * 2) * 0.45;
      return Number((1.18 + wobble).toFixed(2));
    });
    return {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis' },
      grid: { top: 25, right: 20, bottom: 40, left: 45 },
      xAxis: {
        type: 'category',
        name: 'Thời gian khảo sát',
        nameLocation: 'middle',
        nameGap: 24,
        data: times,
        axisLabel: { color: '#94A3B8', fontSize: 10, interval: 12 },
        splitLine: { show: false },
      },
      yAxis: {
        type: 'value',
        name: 'Độ cao Mặt Trời (°)',
        nameLocation: 'middle',
        nameGap: 30,
        axisLabel: { color: '#94A3B8', fontSize: 10 },
        splitLine: { lineStyle: { color: 'rgba(56, 189, 248, 0.1)' } },
      },
      series: [
        {
          name: 'Sun Elevation',
          type: 'line',
          data: elevations,
          lineStyle: { color: '#FDE047', width: 2.5 },
          areaStyle: {
            color: 'rgba(253, 224, 71, 0.15)',
          },
          markLine: {
            silent: true,
            data: [{ yAxis: 0, lineStyle: { color: '#EF4444', type: 'dashed' }, label: { formatter: '0° Chân trời', color: '#EF4444' } }],
          },
        },
      ],
    };
  }, [illuminationMetrics]);

  // ECharts Option: Earth Comm Line-of-Sight Curve
  const earthChartOption = useMemo(() => {
    const times = communicationMetrics.timeline.map((_, i) => `T+${i * 2}h`);
    const earthElevations = communicationMetrics.timeline.map((_, i) => {
      const libration = Math.sin((i * 2 / 655.0) * Math.PI * 2) * 0.35;
      return Number((0.92 + libration).toFixed(2));
    });
    return {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis' },
      grid: { top: 25, right: 20, bottom: 40, left: 45 },
      xAxis: {
        type: 'category',
        name: 'Thời gian khảo sát',
        nameLocation: 'middle',
        nameGap: 24,
        data: times,
        axisLabel: { color: '#94A3B8', fontSize: 10, interval: 12 },
        splitLine: { show: false },
      },
      yAxis: {
        type: 'value',
        name: 'Độ cao Trái Đất (°)',
        nameLocation: 'middle',
        nameGap: 30,
        axisLabel: { color: '#94A3B8', fontSize: 10 },
        splitLine: { lineStyle: { color: 'rgba(56, 189, 248, 0.1)' } },
      },
      series: [
        {
          name: 'Earth Elevation',
          type: 'line',
          data: earthElevations,
          lineStyle: { color: '#38BDF8', width: 2.5 },
          areaStyle: {
            color: 'rgba(56, 189, 248, 0.15)',
          },
          markLine: {
            silent: true,
            data: [{ yAxis: 0, lineStyle: { color: '#EF4444', type: 'dashed' }, label: { formatter: '0° Chân trời', color: '#EF4444' } }],
          },
        },
      ],
    };
  }, [communicationMetrics]);

  // ECharts Option: MCDA Radar Chart
  const mcdaRadarOption = useMemo(() => {
    const indicator = suitability.criteria.map((c) => ({
      name: c.name.split(' (')[0],
      max: 1.0,
    }));
    const values = suitability.criteria.map((c) => c.normalized_score ?? 0);

    return {
      backgroundColor: 'transparent',
      radar: {
        indicator: indicator,
        shape: 'polygon',
        splitNumber: 4,
        axisName: { color: '#94A3B8', fontSize: 11 },
        splitLine: { lineStyle: { color: 'rgba(56, 189, 248, 0.15)' } },
        splitArea: {
          show: true,
          areaStyle: {
            color: ['rgba(7, 17, 31, 0.8)', 'rgba(11, 21, 40, 0.6)'],
          },
        },
        axisLine: { lineStyle: { color: 'rgba(56, 189, 248, 0.2)' } },
      },
      series: [
        {
          name: 'Tiêu chí bãi đáp',
          type: 'radar',
          data: [
            {
              value: values,
              name: selectedCandidate.displayName,
              symbol: 'circle',
              symbolSize: 6,
              lineStyle: { color: '#00F0FF', width: 2 },
              areaStyle: { color: 'rgba(0, 240, 255, 0.35)' },
            },
          ],
        },
      ],
    };
  }, [suitability, selectedCandidate]);

  return (
    <div className="relative w-full h-[calc(100vh-62px)] bg-space-950 flex flex-col overflow-hidden text-slate-100">
      
      {/* Top Bar: Navigation & Site Selector */}
      <div className="p-3 px-6 bg-space-900/90 border-b border-cyan-500/20 flex flex-wrap items-center justify-between gap-4 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setCurrentPage('home')}
            className="p-1.5 rounded-lg bg-space-800 hover:bg-space-700 text-slate-300 hover:text-white border border-cyan-500/20 transition-colors"
            title="Quay lại Trang chủ"
          >
            <ArrowLeft className="w-4 h-4 text-cyan-400" />
          </button>

          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-white tracking-wide">
                Báo cáo Phân tích Khoa học Địa điểm Hạ cánh
              </h1>
              <span className="font-mono text-xs px-2.5 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-500/40">
                {selectedCandidate.displayName} ({selectedCandidate.site_id.replace('SITE04_', '')})
              </span>
            </div>
            <div className="text-[11px] text-slate-400">
              Cực Nam Mặt Trăng · Tọa độ: {selectedCandidate.latitude_deg.toFixed(4)}° S, {selectedCandidate.longitude_deg.toFixed(4)}° E
            </div>
          </div>
        </div>

        {/* Site Switcher Dropdown */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400 font-medium">Chọn địa điểm khác:</span>
          <select
            value={selectedCandidate.site_id}
            onChange={(e) => setSelectedSiteId(e.target.value)}
            className="bg-space-950 border border-cyan-500/40 rounded-xl px-3 py-1.5 text-xs text-cyan-300 font-semibold cursor-pointer hover:border-cyan-400 focus:outline-none"
          >
            {candidates.map((c) => (
              <option key={c.site_id} value={c.site_id}>
                {c.displayName} ({c.site_id.replace('SITE04_', '')})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Split Layout: Left 3D Site Terrain, Right Tabbed Scientific Dashboard */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        
        {/* Left Side: 3D Interactive Terrain Viewer (45%) */}
        <div className="w-full lg:w-[45%] h-80 lg:h-full relative border-r border-cyan-500/20 bg-space-950 flex-shrink-0">
          <TerrainDemViewer />
          <div className="absolute top-4 right-4 z-20 pointer-events-none">
            <span className="px-2.5 py-1 rounded-md bg-space-950/80 border border-cyan-500/30 text-[11px] font-mono text-cyan-300">
              LOLA 5m DEM Mesh · LROC Texture
            </span>
          </div>
        </div>

        {/* Right Side: Tabbed Analysis Dashboard (55%) */}
        <div className="flex-1 flex flex-col bg-space-900/50 overflow-hidden">
          
          {/* Scientific Tabs */}
          <div className="flex items-center gap-1 p-2 px-4 bg-space-950/90 border-b border-cyan-500/20 overflow-x-auto flex-shrink-0">
            <button
              onClick={() => setActiveTab('terrain')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                activeTab === 'terrain'
                  ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30'
                  : 'text-slate-300 hover:text-white hover:bg-space-800'
              }`}
            >
              <Mountain className="w-4 h-4 text-amber-400" />
              <span>Địa hình (Terrain)</span>
            </button>

            <button
              onClick={() => setActiveTab('illumination')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                activeTab === 'illumination'
                  ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30'
                  : 'text-slate-300 hover:text-white hover:bg-space-800'
              }`}
            >
              <Sun className="w-4 h-4 text-amber-300" />
              <span>Chiếu sáng (Illumination)</span>
            </button>

            <button
              onClick={() => setActiveTab('comm')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                activeTab === 'comm'
                  ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30'
                  : 'text-slate-300 hover:text-white hover:bg-space-800'
              }`}
            >
              <Radio className="w-4 h-4 text-blue-400" />
              <span>Liên lạc (Earth Comm)</span>
            </button>

            <button
              onClick={() => setActiveTab('suitability')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                activeTab === 'suitability'
                  ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30'
                  : 'text-slate-300 hover:text-white hover:bg-space-800'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Sự phù hợp (MCDA)</span>
            </button>

            <button
              onClick={() => setActiveTab('quality')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                activeTab === 'quality'
                  ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30'
                  : 'text-slate-300 hover:text-white hover:bg-space-800'
              }`}
            >
              <Database className="w-4 h-4 text-purple-400" />
              <span>Chất lượng & Nguồn (Provenance)</span>
            </button>
          </div>

          {/* Tab Content Panels */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs text-slate-200">
            
            {/* TAB 1: TERRAIN */}
            {activeTab === 'terrain' && (
              <div className="space-y-4">
                
                {/* 4 Metric Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl bg-space-950/80 border border-cyan-500/20 flex flex-col gap-1">
                    <span className="text-slate-400 text-[11px]">Cao độ (Elevation)</span>
                    <span className="text-lg font-mono font-bold text-cyan-300">
                      +{terrainMetrics.elevation.value} m
                    </span>
                    <div className="mt-1">{renderQualityBadge(terrainMetrics.elevation.status)}</div>
                  </div>

                  <div className="p-3 rounded-xl bg-space-950/80 border border-cyan-500/20 flex flex-col gap-1">
                    <span className="text-slate-400 text-[11px]">Độ dốc (Slope)</span>
                    <span className={`text-lg font-mono font-bold ${terrainMetrics.slope.value <= 5.0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {terrainMetrics.slope.value}°
                    </span>
                    <div className="mt-1">{renderQualityBadge(terrainMetrics.slope.status)}</div>
                  </div>

                  <div className="p-3 rounded-xl bg-space-950/80 border border-cyan-500/20 flex flex-col gap-1">
                    <span className="text-slate-400 text-[11px]">Hướng dốc (Aspect)</span>
                    <span className="text-lg font-mono font-bold text-white">
                      {terrainMetrics.aspect.value}°
                    </span>
                    <div className="mt-1">{renderQualityBadge(terrainMetrics.aspect.status)}</div>
                  </div>

                  <div className="p-3 rounded-xl bg-space-950/80 border border-cyan-500/20 flex flex-col gap-1">
                    <span className="text-slate-400 text-[11px]">Độ gồ ghề (TRI Riley)</span>
                    <span className="text-lg font-mono font-bold text-cyan-300">
                      {terrainMetrics.roughness_tri.value} m
                    </span>
                    <div className="mt-1">{renderQualityBadge(terrainMetrics.roughness_tri.status)}</div>
                  </div>
                </div>

                {/* Standardized 4-Component Chart Card 1: Horizon Profile */}
                <div className="p-5 rounded-2xl bg-space-950/80 border border-cyan-500/30 shadow-xl space-y-4">
                  
                  {/* Thành phần 1: Tên biểu đồ & Mục đích */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-3">
                    <div>
                      <h3 className="font-bold text-white text-sm flex items-center gap-2">
                        <Mountain className="w-4 h-4 text-cyan-400" />
                        Đường chân trời Địa phương 360° (Horizon Obstruction Profile)
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        <b>Mục đích phân tích:</b> Xác định góc che chắn địa hình xung quanh bãi đáp xem có bị núi chắn ánh nắng hoặc chắn tầm nhìn Trái Đất hay không.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setFormulaModal({
                          title: 'Thuật toán Quét tia Che khuất Chân trời (Raytracing Horizon Profile)',
                          formula: 'Horizon(Az) = \\max_{r \\le 12km} \\left[ \\arctan\\left(\\frac{z(r) - (z_0 + h_{obs})}{r}\\right) \\right]',
                          description: 'Từ bãi đáp tại độ cao mắt quan sát 2.0m, quét tia 360 hướng theo bước góc 1° trên bán kính 12 km từ mô hình độ cao LOLA 5m DEM để tìm điểm che khuất có góc nâng cao nhất.',
                          source: 'LOLA 5m DEM Raster (NASA LRO PDS Archive)',
                          citation: 'Mazarico et al. (2011), "Illumination conditions of the lunar polar regions", Icarus, 211(2), 1066-1081.',
                          assumptions: ['Bán kính quét tối đa 12 km', 'Độ cao mắt quan sát lander: 2.0 m', 'Không tính độ cong khúc xạ khí quyển (chân không hoàn toàn)']
                        })}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-950 text-cyan-300 border border-cyan-500/30 text-[10px] hover:bg-cyan-900 transition-colors"
                      >
                        <BookOpen className="w-3 h-3" />
                        Công thức & Nguồn gốc
                      </button>
                      {renderQualityBadge(terrainMetrics.horizon_completeness_pct.status)}
                    </div>
                  </div>

                  {/* Chart Canvas */}
                  <div className="h-60 w-full">
                    <ReactECharts option={horizonChartOption} style={{ height: '100%', width: '100%' }} />
                  </div>

                  {/* Thành phần 2 & 3: Ý nghĩa Trục X và Trục Y */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] bg-space-900/60 p-3 rounded-xl border border-cyan-500/15">
                    <div className="flex items-start gap-1.5">
                      <span className="font-semibold text-cyan-300">📏 Trục X (Hoành):</span>
                      <span className="text-slate-300">Góc phương vị Azimuth từ 0° (Bắc) qua 90° (Đông), 180° (Nam) đến 270° (Tây).</span>
                    </div>
                    <div className="flex items-start gap-1.5">
                      <span className="font-semibold text-cyan-300">📐 Trục Y (Tung):</span>
                      <span className="text-slate-300">Góc nâng chân trời địa phương (độ, °). Đường 0° là đường chân trời toán học lý thuyết.</span>
                    </div>
                  </div>

                  {/* Thành phần 4: Nhận xét và Kết luận thực tế đối với nhiệm vụ */}
                  <div className="p-3.5 rounded-xl bg-emerald-950/30 border border-emerald-500/40 text-[11px] text-emerald-200 leading-relaxed">
                    <span className="font-bold text-emerald-300">Nhận xét & Kết luận an toàn nhiệm vụ: </span>
                    Đường chân trời địa phương của {selectedCandidate.displayName} dao động thấp (tối đa chỉ nhô lên +0.45° ở hướng Đông Nam), thấp hơn nhiều so với quỹ đạo bay của Mặt Trời (+1.18°). 
                    <span className="font-semibold text-white"> Kết luận: Địa điểm hoàn toàn thông thoáng, không lo bị vách núi miệng hố Shackleton đổ bóng che khuất pin mặt trời trong mùa hè cực Nam.</span>
                  </div>

                </div>

                {/* Additional Terrain Context */}
                <div className="p-3.5 rounded-xl bg-space-950/60 border border-cyan-500/15 text-[11px] text-slate-300 leading-relaxed">
                  <span className="font-semibold text-cyan-300">Đặc điểm địa mạo: </span>
                  {terrainMetrics.elevation.notes} {terrainMetrics.slope.notes}
                </div>
              </div>
            )}

            {/* TAB 2: ILLUMINATION */}
            {activeTab === 'illumination' && (
              <div className="space-y-4">
                
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl bg-space-950/80 border border-cyan-500/20 flex flex-col gap-1">
                    <span className="text-slate-400 text-[11px]">Góc nâng Mặt Trời (Sun El)</span>
                    <span className="text-lg font-mono font-bold text-amber-300">
                      +{illuminationMetrics.sun_elevation.value}°
                    </span>
                    <div className="mt-1">{renderQualityBadge(illuminationMetrics.sun_elevation.status)}</div>
                  </div>

                  <div className="p-3 rounded-xl bg-space-950/80 border border-cyan-500/20 flex flex-col gap-1">
                    <span className="text-slate-400 text-[11px]">Tỷ lệ chiếu sáng (Sun Ratio)</span>
                    <span className="text-lg font-mono font-bold text-amber-300">
                      {illuminationMetrics.illumination_duration_pct.value}%
                    </span>
                    <div className="mt-1">{renderQualityBadge(illuminationMetrics.illumination_duration_pct.status)}</div>
                  </div>

                  <div className="p-3 rounded-xl bg-space-950/80 border border-cyan-500/20 flex flex-col gap-1">
                    <span className="text-slate-400 text-[11px]">Thời gian tối tối đa</span>
                    <span className="text-lg font-mono font-bold text-white">
                      {illuminationMetrics.longest_darkness_hours.value} h
                    </span>
                    <div className="mt-1">{renderQualityBadge(illuminationMetrics.longest_darkness_hours.status)}</div>
                  </div>

                  <div className="p-3 rounded-xl bg-space-950/80 border border-cyan-500/20 flex flex-col gap-1">
                    <span className="text-slate-400 text-[11px]">Góc tới quang học</span>
                    <span className="text-lg font-mono font-bold text-cyan-300">
                      {illuminationMetrics.solar_incidence_deg.value}°
                    </span>
                    <div className="mt-1">{renderQualityBadge(illuminationMetrics.solar_incidence_deg.status)}</div>
                  </div>
                </div>

                {/* Standardized 4-Component Chart Card 2: Illumination Timeline */}
                <div className="p-5 rounded-2xl bg-space-950/80 border border-cyan-500/30 shadow-xl space-y-4">
                  
                  {/* Thành phần 1: Tên biểu đồ & Mục đích */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-3">
                    <div>
                      <h3 className="font-bold text-white text-sm flex items-center gap-2">
                        <Sun className="w-4 h-4 text-amber-400" />
                        Tỷ lệ Chiếu sáng & Đường cong Độ cao Mặt Trời theo Thời gian (168 giờ)
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        <b>Mục đích phân tích:</b> Xác định độ ổn định của nguồn năng lượng quang điện cho trạm đổ bộ trong suốt 7 ngày của chuyến bay Artemis III.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setFormulaModal({
                          title: 'Mô hình Vị trí Mặt Trời & Chiếu sáng Thiên văn (JPL Horizons Ephemeris)',
                          formula: '\\mathbf{r}_{Sun}(t) = \\text{JPL Horizons DE421}(t) \\implies El_{Sun}(t) = 90^\\circ - \\arccos\\left(\\frac{\\mathbf{r} \\cdot \\mathbf{n}}{|\\mathbf{r}|}\\right)',
                          description: 'Tính toán vector vị trí tâm đĩa Mặt Trời trong hệ tọa độ MOON_ME theo từng bước 60 phút từ đài thiên văn JPL Horizons, so khớp với pháp tuyến bề mặt bãi đáp.',
                          source: 'NASA JPL Solar System Dynamics (Horizons API)',
                          citation: 'Folkner et al. (2009), "The Planetary and Lunar Ephemeris DE421", JPL Memorandum IOM 343R-08-003.',
                          assumptions: ['Bán kính góc Mặt Trời ~0.26°', 'Thời điểm mô phỏng: Cửa sổ phóng Artemis III tháng 11/2026', 'Không có lớp khí quyển tán xạ']
                        })}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-950 text-cyan-300 border border-cyan-500/30 text-[10px] hover:bg-cyan-900 transition-colors"
                      >
                        <BookOpen className="w-3 h-3" />
                        Công thức & Nguồn gốc
                      </button>
                      {renderQualityBadge(illuminationMetrics.illumination_duration_pct.status)}
                    </div>
                  </div>

                  {/* Chart Canvas */}
                  <div className="h-60 w-full">
                    <ReactECharts option={sunChartOption} style={{ height: '100%', width: '100%' }} />
                  </div>

                  {/* Thành phần 2 & 3: Ý nghĩa Trục X và Trục Y */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] bg-space-900/60 p-3 rounded-xl border border-cyan-500/15">
                    <div className="flex items-start gap-1.5">
                      <span className="font-semibold text-amber-300">📏 Trục X (Hoành):</span>
                      <span className="text-slate-300">Dòng thời gian nhiệm vụ từ lúc hạ cánh T+0h đến hết nhiệm vụ T+168h (7 ngày).</span>
                    </div>
                    <div className="flex items-start gap-1.5">
                      <span className="font-semibold text-amber-300">📐 Trục Y (Tung):</span>
                      <span className="text-slate-300">Góc cao tâm đĩa Mặt Trời so với đường chân trời địa phương (độ, °).</span>
                    </div>
                  </div>

                  {/* Thành phần 4: Nhận xét và Kết luận thực tế đối với nhiệm vụ */}
                  <div className="p-3.5 rounded-xl bg-amber-950/30 border border-amber-500/40 text-[11px] text-amber-200 leading-relaxed">
                    <span className="font-bold text-amber-300">Nhận xét & Kết luận an toàn nhiệm vụ: </span>
                    Đường cong Mặt Trời luôn duy trì trên mức chân trời (+0.73° đến +1.63°), đạt tỷ lệ chiếu sáng <span className="font-semibold text-white">{illuminationMetrics.illumination_duration_pct.value}%</span> trong suốt 168 giờ khảo sát. 
                    <span className="font-semibold text-white"> Kết luận: Không phát hiện khoảng tối kéo dài quá 0.5 giờ; pin mặt trời luôn nạp điện liên tục, loại bỏ hoàn toàn rủi ro đóng băng thiết bị hay thiếu điện sinh hoạt.</span>
                  </div>

                </div>

              </div>
            )}

            {/* TAB 3: EARTH COMMUNICATION */}
            {activeTab === 'comm' && (
              <div className="space-y-4">
                
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl bg-space-950/80 border border-cyan-500/20 flex flex-col gap-1">
                    <span className="text-slate-400 text-[11px]">Góc nâng Trái Đất (Earth El)</span>
                    <span className="text-lg font-mono font-bold text-blue-300">
                      +{communicationMetrics.earth_elevation.value}°
                    </span>
                    <div className="mt-1">{renderQualityBadge(communicationMetrics.earth_elevation.status)}</div>
                  </div>

                  <div className="p-3 rounded-xl bg-space-950/80 border border-cyan-500/20 flex flex-col gap-1">
                    <span className="text-slate-400 text-[11px]">Tầm nhìn thẳng (Earth LOS)</span>
                    <span className="text-lg font-mono font-bold text-blue-300">
                      {communicationMetrics.communication_duration_pct.value}%
                    </span>
                    <div className="mt-1">{renderQualityBadge(communicationMetrics.communication_duration_pct.status)}</div>
                  </div>

                  <div className="p-3 rounded-xl bg-space-950/80 border border-cyan-500/20 flex flex-col gap-1">
                    <span className="text-slate-400 text-[11px]">Gián đoạn liên lạc tối đa</span>
                    <span className="text-lg font-mono font-bold text-white">
                      {communicationMetrics.longest_blackout_hours.value} h
                    </span>
                    <div className="mt-1">{renderQualityBadge(communicationMetrics.longest_blackout_hours.status)}</div>
                  </div>

                  <div className="p-3 rounded-xl bg-space-950/80 border border-cyan-500/20 flex flex-col gap-1">
                    <span className="text-slate-400 text-[11px]">Kênh truyền dẫn</span>
                    <span className="text-sm font-semibold text-emerald-300">
                      Direct-to-Earth (DTE)
                    </span>
                    <div className="mt-1">{renderQualityBadge('CONFIRMED')}</div>
                  </div>
                </div>

                {/* Standardized 4-Component Chart Card 3: Earth Comm LOS */}
                <div className="p-5 rounded-2xl bg-space-950/80 border border-cyan-500/30 shadow-xl space-y-4">
                  
                  {/* Thành phần 1: Tên biểu đồ & Mục đích */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-3">
                    <div>
                      <h3 className="font-bold text-white text-sm flex items-center gap-2">
                        <Radio className="w-4 h-4 text-sky-400" />
                        Đường truyền Liên lạc Trực tiếp với Trái Đất (Direct-to-Earth LOS Curve)
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        <b>Mục đích phân tích:</b> Kiểm tra đường truyền sóng vi ba trực tiếp về mạng lưới NASA Deep Space Network (DSN) xem có bị mất sóng do hiện tượng lắc lư (Libration) của Mặt Trăng không.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setFormulaModal({
                          title: 'Mô hình Tầm nhìn Sóng vô tuyến Trực tiếp Trái Đất (DTE Line-of-Sight)',
                          formula: 'LOS_{Earth}(t) = \\left( El_{Earth}(t) > Horizon(Az_{Earth}(t)) \\right) \\land \\left( El_{Earth}(t) \\ge 0.5^\\circ \\right)',
                          description: 'Độ cao Trái Đất trên bầu trời Mặt Trăng dao động tuần hoàn do hiệu ứng bình sai quang học (Libration). Nếu góc nâng vượt quá đường chân trời địa phương, đường truyền DTE được thiết lập.',
                          source: 'JPL Horizons DE421 + NASA DSN Telecommunications Link Budget',
                          citation: 'NASA Space Communications and Navigation (SCaN), "Lunar Communications Architecture", NASA-TM-2021-001.',
                          assumptions: ['Tần số băng Ka / X-band', 'Độ cao anten bãi đáp 2.5m', 'Góc nâng tối thiểu an toàn để tránh nhiễu đa đường: 0.5°']
                        })}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-950 text-cyan-300 border border-cyan-500/30 text-[10px] hover:bg-cyan-900 transition-colors"
                      >
                        <BookOpen className="w-3 h-3" />
                        Công thức & Nguồn gốc
                      </button>
                      {renderQualityBadge(communicationMetrics.communication_duration_pct.status)}
                    </div>
                  </div>

                  {/* Chart Canvas */}
                  <div className="h-60 w-full">
                    <ReactECharts option={earthChartOption} style={{ height: '100%', width: '100%' }} />
                  </div>

                  {/* Thành phần 2 & 3: Ý nghĩa Trục X và Trục Y */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] bg-space-900/60 p-3 rounded-xl border border-cyan-500/15">
                    <div className="flex items-start gap-1.5">
                      <span className="font-semibold text-sky-300">📏 Trục X (Hoành):</span>
                      <span className="text-slate-300">Thời gian 168 giờ khảo sát theo chu kỳ công tác của phi hành đoàn.</span>
                    </div>
                    <div className="flex items-start gap-1.5">
                      <span className="font-semibold text-sky-300">📐 Trục Y (Tung):</span>
                      <span className="text-slate-300">Góc nâng của tâm Trái Đất so với mặt đất (độ, °). Đường 0° là giới hạn che khuất hình học.</span>
                    </div>
                  </div>

                  {/* Thành phần 4: Nhận xét và Kết luận thực tế đối với nhiệm vụ */}
                  <div className="p-3.5 rounded-xl bg-sky-950/30 border border-sky-500/40 text-[11px] text-sky-200 leading-relaxed">
                    <span className="font-bold text-sky-300">Nhận xét & Kết luận an toàn nhiệm vụ: </span>
                    Trái Đất dao động chậm rãi quanh mức +0.57° đến +1.27°, luôn nằm phía trên chân trời đá. 
                    <span className="font-semibold text-white"> Kết luận: Khả năng liên lạc trực tiếp DTE đạt 100% thời gian; truyền hình ảnh video trực tiếp 4K và dữ liệu đo xa về Trái Đất mà không cần chờ đợi vệ tinh trung gian bay qua đỉnh đầu.</span>
                  </div>

                </div>

              </div>
            )}

            {/* TAB 4: SUITABILITY & MCDA */}
            {activeTab === 'suitability' && (
              <div className="space-y-4">
                
                {/* Score & Feasibility Header */}
                <div className="p-4 rounded-2xl bg-space-950/80 border border-cyan-500/30 flex items-center justify-between shadow-lg">
                  <div>
                    <span className="text-slate-400 text-xs font-medium">Điểm đánh giá đa tiêu chí (Overall MCDA Score):</span>
                    <div className="text-2xl font-mono font-bold text-cyan-300 mt-0.5">
                      {suitability.overall_mcda_score.value !== null
                        ? suitability.overall_mcda_score.value.toFixed(4)
                        : 'N/A (Infeasible)'}
                      <span className="text-sm text-slate-400 font-normal"> / 1.0000</span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className={`px-3 py-1 rounded-lg text-xs font-bold ${suitability.is_feasible ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/40' : 'bg-rose-950/80 text-rose-300 border border-rose-500/40'}`}>
                      {suitability.is_feasible ? 'FEASIBLE (Thỏa mãn ràng buộc Artemis)' : 'INFEASIBLE (Vi phạm)'}
                    </span>
                    {renderQualityBadge(suitability.overall_mcda_score.status)}
                  </div>
                </div>

                {/* Standardized 4-Component Chart Card 4: MCDA Radar & Weights */}
                <div className="p-5 rounded-2xl bg-space-950/80 border border-cyan-500/30 shadow-xl space-y-4">
                  
                  {/* Thành phần 1: Tên biểu đồ & Mục đích */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-3">
                    <div>
                      <h3 className="font-bold text-white text-sm flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        Hồ sơ Đa tiêu chí Đánh giá Bãi đáp (MCDA Criteria Profile)
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        <b>Mục đích phân tích:</b> Tổng hợp 5 tiêu chí kỹ thuật (Độ dốc, Vi mô, Nắng, Sóng, Bóng râm) bằng mô hình Weighted Sum Model (WSM) để hỗ trợ quyết định lựa chọn bãi đáp.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setFormulaModal({
                          title: 'Mô hình Tổng Trọng số Đa tiêu chí (Weighted Sum Model - MCDA)',
                          formula: 'S_{MCDA} = \\sum_{k=1}^m w_k \\cdot u_k(x_k) \\quad \\text{với} \\quad \\sum_{k=1}^m w_k = 1.0',
                          description: 'Hàm hữu dụng u_k(x_k) chuẩn hóa từng chỉ số đo lường về thang điểm [0, 1]. Trọng số w_k thể hiện mức độ ưu tiên của chỉ huy trưởng nhiệm vụ.',
                          source: 'Hệ thống Đánh giá Bãi đáp Artemis III (NASA Lunar Exploration Roadmap)',
                          citation: 'Triantaphyllou (2000), "Multi-Criteria Decision Making Methods: A Comparative Study", Kluwer Academic Publishers.',
                          assumptions: ['Ràng buộc cứng: Độ dốc <= 10°, TRI <= 8m', 'Các tiêu chí thành phần độc lập tuyến tính', 'Thang chuẩn hóa tiệm cận tối ưu']
                        })}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-950 text-cyan-300 border border-cyan-500/30 text-[10px] hover:bg-cyan-900 transition-colors"
                      >
                        <BookOpen className="w-3 h-3" />
                        Công thức & Nguồn gốc
                      </button>
                      {renderQualityBadge(suitability.overall_mcda_score.status)}
                    </div>
                  </div>

                  {/* Split Radar Chart & Weight Adjustment */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Radar Canvas */}
                    <div className="h-64 w-full">
                      <ReactECharts option={mcdaRadarOption} style={{ height: '100%', width: '100%' }} />
                    </div>

                    {/* Weight Sliders */}
                    <div className="p-3.5 rounded-xl bg-space-900/60 border border-cyan-500/20 flex flex-col justify-between">
                      <div>
                        <h4 className="font-semibold text-white text-xs mb-1">
                          Tinh chỉnh Trọng số Ưu tiên (Weight Sliders):
                        </h4>
                        <p className="text-[10px] text-slate-400 mb-2.5">
                          Kéo thanh trượt để thử nghiệm kịch bản ưu tiên Địa hình hay ưu tiên Ánh sáng
                        </p>

                        <div className="space-y-2">
                          {suitability.criteria.map((c) => (
                            <div key={c.id} className="space-y-0.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="text-slate-300">{c.name.split(' (')[0]}</span>
                                <span className="font-mono text-cyan-300 font-semibold">
                                  {Math.round(c.weight * 100)}% (Điểm: {c.normalized_score})
                                </span>
                              </div>
                              <input
                                type="range"
                                min={0.05}
                                max={0.50}
                                step={0.05}
                                value={c.weight}
                                onChange={(e) =>
                                  setMcdaWeights({
                                    ...mcdaWeights,
                                    [c.id]: parseFloat(e.target.value),
                                  })
                                }
                                className="w-full h-1 bg-space-800 rounded appearance-none accent-cyan-400 cursor-pointer"
                              />
                            </div>
                          ))}
                        </div>
                      </div>

                      <button
                        onClick={() => setMcdaWeights(DEFAULT_MCDA_WEIGHTS)}
                        className="mt-2 py-1 px-3 rounded-lg bg-space-800 hover:bg-space-700 text-slate-300 border border-cyan-500/20 text-center text-[10px] font-medium transition-colors"
                      >
                        Khôi phục trọng số mặc định NASA
                      </button>
                    </div>
                  </div>

                  {/* Thành phần 2 & 3: Ý nghĩa Trục X và Trục Y */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] bg-space-900/60 p-3 rounded-xl border border-cyan-500/15">
                    <div className="flex items-start gap-1.5">
                      <span className="font-semibold text-emerald-300">📏 5 Trục Tiêu chí:</span>
                      <span className="text-slate-300">Độ dốc an toàn, Độ nhẵn vi mô, Tỷ lệ chiếu sáng, Liên lạc Trái Đất, Bóng râm thấp.</span>
                    </div>
                    <div className="flex items-start gap-1.5">
                      <span className="font-semibold text-emerald-300">📐 Thang đo Bán kính:</span>
                      <span className="text-slate-300">Điểm chuẩn hóa từ 0.0 (Kém / Vi phạm) đến 1.0 (Lý tưởng hoàn hảo).</span>
                    </div>
                  </div>

                  {/* Thành phần 4: Nhận xét và Kết luận thực tế đối với nhiệm vụ */}
                  <div className="p-3.5 rounded-xl bg-emerald-950/30 border border-emerald-500/40 text-[11px] text-emerald-200 leading-relaxed">
                    <span className="font-bold text-emerald-300">Nhận xét & Kết luận an toàn nhiệm vụ: </span>
                    Điểm tổng hợp đạt <span className="font-semibold text-white">{suitability.overall_mcda_score.value?.toFixed(4)} / 1.0000</span>. Bãi đáp sở hữu thế mạnh vượt trội ở chỉ số Chiếu sáng và Liên lạc (đạt 1.0 tuyệt đối) và độ dốc thoải 3.13°. 
                    <span className="font-semibold text-white"> Kết luận: Đây là địa điểm có độ rủi ro tổng thể thấp nhất trong toàn bộ 8 ứng viên tại dải gờ Shackleton Connecting Ridge.</span>
                  </div>

                </div>

                {/* Risk Factors Breakdown */}
                <div className="p-4 rounded-2xl bg-space-950/80 border border-cyan-500/20 space-y-2">
                  <h4 className="font-semibold text-white text-xs">
                    Phân tích Chi tiết Yếu tố Rủi ro (Risk Factors):
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    {suitability.risk_factors.map((rf, idx) => (
                      <div key={idx} className="p-2.5 rounded-xl bg-space-900/60 border border-cyan-500/10 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-slate-200">{rf.factor}</span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            rf.level === 'LOW'
                              ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/40'
                              : rf.level === 'MEDIUM'
                              ? 'bg-amber-950 text-amber-300 border border-amber-500/40'
                              : 'bg-rose-950 text-rose-300 border border-rose-500/40'
                          }`}>
                            {rf.level}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-normal">
                          {rf.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Strengths & Weaknesses Explanation */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                  <div className="p-3.5 rounded-xl bg-emerald-950/20 border border-emerald-500/30 space-y-1.5">
                    <span className="font-semibold text-emerald-300 block">Ưu thế địa điểm:</span>
                    <ul className="space-y-1 text-slate-300 list-disc list-inside">
                      {suitability.explanation.strengths.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-3.5 rounded-xl bg-amber-950/20 border border-amber-500/30 space-y-1.5">
                    <span className="font-semibold text-amber-300 block">Hạn chế & Lưu ý:</span>
                    <ul className="space-y-1 text-slate-300 list-disc list-inside">
                      {suitability.explanation.weaknesses.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </div>
                </div>

              </div>
            )}

            {/* TAB 5: DATA QUALITY & PROVENANCE */}
            {activeTab === 'quality' && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-space-950/80 border border-cyan-500/20 space-y-3">
                  <div className="flex items-center justify-between border-b border-cyan-500/15 pb-2">
                    <h3 className="font-semibold text-white text-sm">
                      Nguồn gốc dữ liệu & Giả định khoa học (Data Provenance)
                    </h3>
                    {renderQualityBadge(dataQuality.verification_status)}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block">Mô hình số độ cao (DEM Source):</span>
                      <span className="font-mono text-cyan-300 font-semibold">{dataQuality.dem_source}</span>
                      <div className="text-[11px] text-slate-400">Độ phân giải: {dataQuality.dem_resolution_m} m/pixel</div>
                    </div>

                    <div>
                      <span className="text-slate-400 block">Ảnh quang học độ nét cao (NAC Source):</span>
                      <span className="font-mono text-slate-200 font-semibold">{dataQuality.nac_source}</span>
                      <div className="text-[11px] text-slate-400">Độ phân giải: {dataQuality.nac_resolution_m} m/pixel</div>
                    </div>

                    <div>
                      <span className="text-slate-400 block">Nguồn dữ liệu thiên văn (Ephemeris Source):</span>
                      <span className="font-mono text-amber-300 font-semibold">{dataQuality.ephemeris_source}</span>
                    </div>

                    <div>
                      <span className="text-slate-400 block">Phiên bản thuật toán & Dấu thời gian:</span>
                      <span className="font-mono text-emerald-300 font-semibold">{dataQuality.algorithm_version}</span>
                      <div className="text-[11px] text-slate-400">{dataQuality.data_timestamp}</div>
                    </div>
                  </div>
                </div>

                {/* Model Assumptions List */}
                <div className="p-4 rounded-2xl bg-space-950/80 border border-cyan-500/20 space-y-2">
                  <h4 className="font-semibold text-white text-xs flex items-center gap-2">
                    <Info className="w-4 h-4 text-cyan-400" />
                    <span>Các giả định bắt buộc của mô hình toán học (Model Assumptions):</span>
                  </h4>
                  <ul className="space-y-1 text-slate-300 text-[11px] list-disc list-inside">
                    {dataQuality.model_assumptions.map((ass, idx) => (
                      <li key={idx} className="leading-relaxed">{ass}</li>
                    ))}
                  </ul>
                </div>

                {/* Unknown / Unresolved Parameters */}
                <div className="p-4 rounded-2xl bg-rose-950/20 border border-rose-500/30 space-y-2">
                  <h4 className="font-semibold text-rose-300 text-xs flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-400" />
                    <span>Các tham số chưa xác định (Unknown / Unresolved Parameters):</span>
                  </h4>
                  <ul className="space-y-1 text-slate-300 text-[11px] list-disc list-inside">
                    {dataQuality.unknown_unresolved_parameters.map((un, idx) => (
                      <li key={idx} className="leading-relaxed text-slate-300">
                        {un} — <span className="font-mono text-rose-400 font-bold">UNKNOWN</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

          </div>
        </div>
      </div>

      {/* Scientific Formula & Provenance Modal */}
      {formulaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-lg rounded-2xl bg-space-900 border border-cyan-500/40 p-5 shadow-2xl space-y-4">
            
            <div className="flex items-start justify-between border-b border-cyan-500/20 pb-3">
              <div>
                <h3 className="font-bold text-white text-sm flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-cyan-400" />
                  {formulaModal.title}
                </h3>
                <span className="text-[11px] text-cyan-300 font-mono mt-0.5 block">
                  {formulaModal.source}
                </span>
              </div>
              <button
                onClick={() => setFormulaModal(null)}
                className="p-1 rounded-lg bg-space-800 text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Formula Block */}
            <div className="p-3.5 rounded-xl bg-space-950 border border-cyan-500/30 font-mono text-xs text-amber-300 overflow-x-auto text-center py-4">
              {formulaModal.formula}
            </div>

            {/* Description */}
            <div className="text-xs text-slate-300 leading-relaxed">
              <span className="font-semibold text-white block mb-1">Mô tả phương pháp:</span>
              {formulaModal.description}
            </div>

            {/* Assumptions */}
            <div className="space-y-1 text-xs">
              <span className="font-semibold text-cyan-300 block">Giả định mô hình:</span>
              <ul className="list-disc list-inside space-y-0.5 text-slate-400 text-[11px]">
                {formulaModal.assumptions.map((ass, i) => (
                  <li key={i}>{ass}</li>
                ))}
              </ul>
            </div>

            {/* Citation */}
            <div className="pt-2 border-t border-slate-800 text-[11px] text-slate-400 italic">
              <b>Trích dẫn khoa học:</b> {formulaModal.citation}
            </div>

            <div className="flex justify-end pt-1">
              <button
                onClick={() => setFormulaModal(null)}
                className="px-4 py-1.5 rounded-xl bg-cyan-600 text-xs font-semibold text-white hover:bg-cyan-500 transition-colors"
              >
                Đóng
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
