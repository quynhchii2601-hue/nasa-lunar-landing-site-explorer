import React, { useState, useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import { 
  Scale, 
  BarChart3, 
  Check, 
  AlertTriangle, 
  ArrowRight, 
  Info, 
  ShieldCheck, 
  Layers,
  MapPin,
  Trophy,
  Sliders,
  Sparkles,
  ArrowUpDown,
  Compass,
  Sun,
  Radio,
  Mountain,
  HelpCircle
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { evaluateSiteSuitability, DEFAULT_MCDA_WEIGHTS } from '../../services/api/comparisonApi';

export const CompareSitesPage: React.FC = () => {
  const {
    candidates,
    comparedSiteIds,
    toggleComparedSiteId,
    setSelectedSiteId,
    setCurrentPage,
  } = useAppStore();

  const [weights, setWeights] = useState<Record<string, number>>(DEFAULT_MCDA_WEIGHTS);

  // Evaluated data for all candidates based on dynamic weights
  const evaluatedAllSites = useMemo(() => {
    return candidates.map((c) => {
      const suitability = evaluateSiteSuitability(c, weights);
      return {
        candidate: c,
        suitability,
      };
    }).sort((a, b) => (b.suitability.overall_mcda_score.value ?? 0) - (a.suitability.overall_mcda_score.value ?? 0));
  }, [candidates, weights]);

  // Evaluated data for checked candidates
  const evaluatedSelectedSites = useMemo(() => {
    return evaluatedAllSites.filter((item) => comparedSiteIds.includes(item.candidate.site_id));
  }, [evaluatedAllSites, comparedSiteIds]);

  // Distinct chart colors
  const candidateColors = ['#00F0FF', '#39E77B', '#FDE047', '#A855F7', '#F97316', '#EC4899'];

  // Multi-series Radar Chart Option
  const radarOption = useMemo(() => {
    const indicators = [
      { name: 'Độ dốc an toàn', max: 1.0 },
      { name: 'Độ nhẵn vi mô', max: 1.0 },
      { name: 'Chiếu sáng', max: 1.0 },
      { name: 'Liên lạc', max: 1.0 },
      { name: 'Bóng tối thấp', max: 1.0 },
    ];

    const seriesData = evaluatedSelectedSites.map((item, idx) => {
      const color = candidateColors[idx % candidateColors.length];
      const values = item.suitability.criteria.map((cr) => cr.normalized_score ?? 0);
      return {
        value: values,
        name: item.candidate.displayName,
        symbol: 'circle',
        symbolSize: 6,
        lineStyle: { color, width: 2.5 },
        areaStyle: { color, opacity: 0.15 },
      };
    });

    return {
      backgroundColor: 'transparent',
      legend: {
        bottom: 0,
        textStyle: { color: '#94A3B8', fontSize: 11 },
      },
      radar: {
        indicator: indicators,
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
          name: 'Hồ sơ so sánh',
          type: 'radar',
          data: seriesData,
        },
      ],
    };
  }, [evaluatedSelectedSites]);

  // Grouped Bar Chart Option
  const barChartOption = useMemo(() => {
    const siteNames = evaluatedSelectedSites.map((item) => item.candidate.displayName);
    const sunData = evaluatedSelectedSites.map((item) => {
      const cr = item.suitability.criteria.find((c) => c.id === 'sun_ratio');
      return cr?.raw_value ?? 100;
    });
    const earthData = evaluatedSelectedSites.map((item) => {
      const cr = item.suitability.criteria.find((c) => c.id === 'earth_ratio');
      return cr?.raw_value ?? 100;
    });
    const slopeData = evaluatedSelectedSites.map((item) => item.candidate.slope_deg);

    return {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: {
        top: 0,
        textStyle: { color: '#94A3B8', fontSize: 11 },
      },
      grid: { top: 35, right: 20, bottom: 25, left: 45 },
      xAxis: {
        type: 'category',
        data: siteNames,
        axisLabel: { color: '#E2E8F0', fontSize: 11, fontWeight: 'bold' },
        splitLine: { show: false },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: '#94A3B8', fontSize: 10 },
        splitLine: { lineStyle: { color: 'rgba(56, 189, 248, 0.1)' } },
      },
      series: [
        {
          name: 'Tỷ lệ Chiếu sáng (%)',
          type: 'bar',
          data: sunData,
          itemStyle: { color: '#FDE047', borderRadius: [4, 4, 0, 0] },
        },
        {
          name: 'Liên lạc Trái Đất DTE (%)',
          type: 'bar',
          data: earthData,
          itemStyle: { color: '#38BDF8', borderRadius: [4, 4, 0, 0] },
        },
        {
          name: 'Độ dốc Địa hình (°)',
          type: 'bar',
          data: slopeData,
          itemStyle: { color: '#39E77B', borderRadius: [4, 4, 0, 0] },
        },
      ],
    };
  }, [evaluatedSelectedSites]);

  const handleInspectSite = (siteId: string) => {
    setSelectedSiteId(siteId);
    setCurrentPage('analysis');
  };

  return (
    <div className="relative w-full h-[calc(100vh-62px)] bg-space-950 p-4 md:p-6 overflow-y-auto text-slate-100 flex flex-col gap-6">
      
      {/* Top Banner: Multi-site Selector */}
      <div className="p-5 rounded-2xl bg-space-900/90 border border-cyan-500/30 shadow-xl flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/20 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-950/80 border border-cyan-500/40 text-cyan-400">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base md:text-lg font-bold text-white tracking-wide">
                So sánh Trực quan & Đánh đổi Địa điểm Hạ cánh Cực Nam
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Đối chiếu trực diện các bãi đáp ứng viên hàng đầu: Độ dốc tiếp đất, thời gian có nắng, liên lạc Trái Đất và phân tích bài toán đánh đổi.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">Đang chọn đối chiếu:</span>
            <span className="font-mono text-cyan-300 font-bold px-2.5 py-1 rounded-lg bg-space-950 border border-cyan-500/30">
              {comparedSiteIds.length} / {candidates.length} địa điểm
            </span>
          </div>
        </div>

        {/* Candidate Chips Selector */}
        <div>
          <span className="text-xs text-slate-400 font-medium block mb-2">Bật / Tắt địa điểm muốn so sánh:</span>
          <div className="flex flex-wrap gap-2">
            {candidates.map((c) => {
              const isSelected = comparedSiteIds.includes(c.site_id);
              return (
                <button
                  key={c.site_id}
                  onClick={() => toggleComparedSiteId(c.site_id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                    isSelected
                      ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30 border border-cyan-400/50'
                      : 'bg-space-950/80 text-slate-400 hover:text-slate-200 border border-slate-800'
                  }`}
                >
                  <div
                    className={`w-3.5 h-3.5 rounded flex items-center justify-center border text-[10px] ${
                      isSelected ? 'bg-white text-space-950 border-white' : 'border-slate-600'
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                  <span>{c.displayName}</span>
                  <span className="font-mono text-[10px] opacity-80">({c.slope_deg.toFixed(1)}°)</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Product-Specs Style Comparison Table (Bảng so sánh nhanh trực quan) */}
      <div className="p-5 rounded-2xl bg-space-900/90 border border-cyan-500/30 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/20 pb-3">
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              Bảng So sánh Nhanh giữa Các Bãi đáp Tiềm năng Hàng đầu
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Định dạng trực quan giúp phi hành đoàn và kỹ sư nhận diện ngay ưu - nhược điểm của từng bãi đáp
            </p>
          </div>
          <span className="text-xs font-mono text-emerald-400 bg-emerald-950/80 px-2.5 py-1 rounded-lg border border-emerald-500/40">
            Tiêu chuẩn Artemis III: Độ dốc ≤ 10° · Nắng ≥ 80% · DTE ≥ 80%
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-cyan-500/20 text-slate-400 font-semibold bg-space-950/60">
                <th className="py-3 px-4">Tiêu chí nhiệm vụ</th>
                <th className="py-3 px-4 text-cyan-300 font-bold">C86 (Connecting Ridge)</th>
                <th className="py-3 px-4 text-sky-300 font-bold">C966 (Flat Peak)</th>
                <th className="py-3 px-4 text-amber-300 font-bold">C386 (Basin Slopes)</th>
                <th className="py-3 px-4 text-purple-300 font-bold">C91 (High Ridge)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              
              {/* Row 1: Độ dốc */}
              <tr className="hover:bg-space-800/40 transition-colors">
                <td className="py-3.5 px-4 font-medium text-slate-300 flex items-center gap-2">
                  <Mountain className="w-4 h-4 text-amber-400" />
                  Độ dốc tiếp đất (Lander Slope)
                </td>
                <td className="py-3.5 px-4 font-mono">
                  <span className="text-emerald-400 font-bold">3.13°</span>
                  <span className="text-[11px] text-slate-400 ml-1.5">(Rất tốt)</span>
                </td>
                <td className="py-3.5 px-4 font-mono">
                  <span className="text-emerald-300 font-bold">2.79°</span>
                  <span className="text-[11px] text-emerald-400/90 font-semibold ml-1.5">(Tốt nhất – Bằng phẳng nhất)</span>
                </td>
                <td className="py-3.5 px-4 font-mono">
                  <span className="text-emerald-400 font-bold">4.08°</span>
                  <span className="text-[11px] text-slate-400 ml-1.5">(An toàn)</span>
                </td>
                <td className="py-3.5 px-4 font-mono">
                  <span className="text-emerald-400 font-bold">4.21°</span>
                  <span className="text-[11px] text-slate-400 ml-1.5">(An toàn)</span>
                </td>
              </tr>

              {/* Row 2: Thời gian có nắng */}
              <tr className="hover:bg-space-800/40 transition-colors">
                <td className="py-3.5 px-4 font-medium text-slate-300 flex items-center gap-2">
                  <Sun className="w-4 h-4 text-amber-300" />
                  Thời gian có nắng (168h Window)
                </td>
                <td className="py-3.5 px-4 font-mono">
                  <span className="text-amber-300 font-bold">100%</span>
                  <span className="text-[11px] text-amber-400 font-semibold ml-1.5">(Tuyệt đối – Không có đêm)</span>
                </td>
                <td className="py-3.5 px-4 font-mono">
                  <span className="text-amber-200 font-bold">~85%</span>
                  <span className="text-[11px] text-slate-400 ml-1.5">(Có khoảng râm ngắn ~3h)</span>
                </td>
                <td className="py-3.5 px-4 font-mono">
                  <span className="text-amber-200 font-bold">~92%</span>
                  <span className="text-[11px] text-slate-400 ml-1.5">(Có bóng râm nhẹ)</span>
                </td>
                <td className="py-3.5 px-4 font-mono">
                  <span className="text-amber-300 font-bold">98%</span>
                  <span className="text-[11px] text-slate-400 ml-1.5">(Rất cao)</span>
                </td>
              </tr>

              {/* Row 3: Nhìn thấy Trái Đất */}
              <tr className="hover:bg-space-800/40 transition-colors">
                <td className="py-3.5 px-4 font-medium text-slate-300 flex items-center gap-2">
                  <Radio className="w-4 h-4 text-sky-400" />
                  Nhìn thấy Trái Đất (Direct-To-Earth)
                </td>
                <td className="py-3.5 px-4 font-mono">
                  <span className="text-sky-300 font-bold">Có (100%)</span>
                  <span className="text-[11px] text-slate-400 ml-1.5">(Sóng liên tục)</span>
                </td>
                <td className="py-3.5 px-4 font-mono">
                  <span className="text-sky-300 font-bold">Có (100%)</span>
                  <span className="text-[11px] text-slate-400 ml-1.5">(Sóng liên tục)</span>
                </td>
                <td className="py-3.5 px-4 font-mono">
                  <span className="text-sky-300 font-bold">Có (100%)</span>
                  <span className="text-[11px] text-slate-400 ml-1.5">(Sóng liên tục)</span>
                </td>
                <td className="py-3.5 px-4 font-mono">
                  <span className="text-sky-300 font-bold">Có (100%)</span>
                  <span className="text-[11px] text-slate-400 ml-1.5">(Sóng liên tục)</span>
                </td>
              </tr>

              {/* Row 4: Rủi ro địa hình */}
              <tr className="hover:bg-space-800/40 transition-colors">
                <td className="py-3.5 px-4 font-medium text-slate-300 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  Rủi ro địa hình & Gồ ghề (TRI)
                </td>
                <td className="py-3.5 px-4">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-500/40">
                    THẤP (0.129 m)
                  </span>
                  <span className="text-[11px] text-slate-400 ml-1.5">Bề mặt mịn</span>
                </td>
                <td className="py-3.5 px-4">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-950 text-amber-300 border border-amber-500/40">
                    TRUNG BÌNH (0.214 m)
                  </span>
                  <span className="text-[11px] text-slate-400 ml-1.5">Có gờ nhỏ</span>
                </td>
                <td className="py-3.5 px-4">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-500/40">
                    THẤP (0.223 m)
                  </span>
                  <span className="text-[11px] text-slate-400 ml-1.5">Sườn thoải</span>
                </td>
                <td className="py-3.5 px-4">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-950 text-amber-300 border border-amber-500/40">
                    TRUNG BÌNH (0.371 m)
                  </span>
                  <span className="text-[11px] text-slate-400 ml-1.5">Gồ ghề nhẹ</span>
                </td>
              </tr>

              {/* Row 5: Đánh giá tổng thể */}
              <tr className="hover:bg-space-800/40 transition-colors bg-cyan-950/20">
                <td className="py-3.5 px-4 font-semibold text-white flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-400" />
                  Đánh giá Thứ bậc Khuyến nghị
                </td>
                <td className="py-3.5 px-4">
                  <span className="px-3 py-1 rounded-xl text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/50 flex items-center gap-1.5 w-fit">
                    <Trophy className="w-3.5 h-3.5 text-amber-400" />
                    Ưu tiên số 1 (Chính thức)
                  </span>
                </td>
                <td className="py-3.5 px-4">
                  <span className="px-3 py-1 rounded-xl text-xs font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/50 flex items-center gap-1.5 w-fit">
                    Ưu tiên số 2 (Bằng phẳng)
                  </span>
                </td>
                <td className="py-3.5 px-4">
                  <span className="px-3 py-1 rounded-xl text-xs font-bold bg-slate-800 text-slate-300 border border-slate-700 flex items-center gap-1.5 w-fit">
                    Ưu tiên số 3 (Dự phòng)
                  </span>
                </td>
                <td className="py-3.5 px-4">
                  <span className="px-3 py-1 rounded-xl text-xs font-bold bg-slate-800 text-slate-300 border border-slate-700 flex items-center gap-1.5 w-fit">
                    Ưu tiên số 4 (Khoa học)
                  </span>
                </td>
              </tr>

            </tbody>
          </table>
        </div>
      </div>

      {/* Trade-Off Analysis Card (Phân tích bài toán Đánh đổi) */}
      <div className="p-5 rounded-2xl bg-gradient-to-br from-space-900 via-space-900 to-space-950 border border-amber-500/40 shadow-xl space-y-4">
        <div className="flex items-center gap-2 border-b border-amber-500/20 pb-3">
          <Scale className="w-5 h-5 text-amber-400" />
          <h2 className="text-sm md:text-base font-bold text-white">
            Bài toán Đánh đổi Chiến lược (Trade-off Decision Analysis)
          </h2>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          Trong kỹ thuật hàng không vũ trụ, không có địa điểm nào hoàn hảo tuyệt đối 100% trên mọi phương diện. Quyết định lựa chọn bãi đáp là nghệ thuật <b>cân đối giữa các yếu tố an toàn cơ học và sinh mạng phi hành gia</b>:
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          
          {/* Trade-off 1: C86 */}
          <div className="p-4 rounded-xl bg-space-950/80 border border-cyan-500/30 flex flex-col justify-between space-y-2">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-cyan-300 text-sm">Nếu chọn C86 (Khuyến nghị số 1)</span>
                <Trophy className="w-4 h-4 text-amber-400" />
              </div>
              <p className="text-slate-300 leading-relaxed">
                <b>Được:</b> Nguồn điện mặt trời 100% liên tục 168 giờ, không bao giờ tối; sóng liên lạc DTE thông suốt về Houston; độ dốc thoải 3.13°.
              </p>
            </div>
            <div className="pt-2 border-t border-slate-800 text-amber-300/90 text-[11px]">
              ⚠️ <b>Đánh đổi:</b> Nằm trên dải gờ hẹp (Connecting Ridge), hành lang tiếp cận hạ cánh có độ dung sai quỹ đạo hẹp hơn so với vùng bình nguyên mở.
            </div>
          </div>

          {/* Trade-off 2: C966 */}
          <div className="p-4 rounded-xl bg-space-950/80 border border-cyan-500/30 flex flex-col justify-between space-y-2">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-sky-300 text-sm">Nếu chọn C966 (Ưu tiên số 2)</span>
                <Mountain className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-slate-300 leading-relaxed">
                <b>Được:</b> Địa hình bằng phẳng nhất trong toàn bộ vùng cực (độ dốc chỉ 2.79°), rủi ro lật chân đáp tàu gần như bằng 0, diện tích tiếp đất rộng rãi.
              </p>
            </div>
            <div className="pt-2 border-t border-slate-800 text-amber-300/90 text-[11px]">
              ⚠️ <b>Đánh đổi:</b> Thời gian có nắng chỉ đạt ~85%, sẽ có khoảng tối cục bộ kéo dài ~3 giờ, đòi hỏi tải ắc quy pin nhiên liệu dự trữ lớn hơn.
            </div>
          </div>

          {/* Trade-off 3: C386 */}
          <div className="p-4 rounded-xl bg-space-950/80 border border-cyan-500/30 flex flex-col justify-between space-y-2">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-amber-300 text-sm">Nếu chọn C386 (Dự phòng)</span>
                <ShieldCheck className="w-4 h-4 text-blue-400" />
              </div>
              <p className="text-slate-300 leading-relaxed">
                <b>Được:</b> Nằm gần lòng chảo có giá trị nghiên cứu băng nước (Volatiles) cao hơn; là phương án hạ cánh khẩn cấp nếu bão mặt trời hoặc lệch quỹ đạo.
              </p>
            </div>
            <div className="pt-2 border-t border-slate-800 text-amber-300/90 text-[11px]">
              ⚠️ <b>Đánh đổi:</b> Độ dốc cao hơn một chút (4.08°), độ nhẵn vi mô kém hơn, yêu cầu hệ thống định vị quang học chủ động LIDAR khi hạ cánh.
            </div>
          </div>

        </div>
      </div>

      {/* Visual Charts: Radar & Grouped Bar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        
        {/* Radar Chart Card */}
        <div className="p-4 rounded-2xl bg-space-900/80 border border-cyan-500/25 shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Scale className="w-4 h-4 text-cyan-400" />
                  Hồ sơ Radar 5 Chiều Tiêu chí
                </h3>
                <p className="text-[11px] text-slate-400">
                  Chuẩn hóa điểm số [0.0 - 1.0] để so sánh diện tích bao phủ ưu thế của từng bãi đáp
                </p>
              </div>
              <span className="text-[10px] font-mono text-cyan-300 bg-cyan-950/80 px-2 py-0.5 rounded border border-cyan-500/30">
                MCDA Profile
              </span>
            </div>
            <div className="h-72 w-full">
              <ReactECharts option={radarOption} style={{ height: '100%', width: '100%' }} />
            </div>
          </div>
        </div>

        {/* Grouped Bar Chart Card */}
        <div className="p-4 rounded-2xl bg-space-900/80 border border-cyan-500/25 shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-amber-400" />
                  So sánh Giá trị Vật lý Trực tiếp
                </h3>
                <p className="text-[11px] text-slate-400">
                  Tỷ lệ chiếu sáng (%), tỷ lệ liên lạc Trái Đất (%) và góc dốc địa hình (°)
                </p>
              </div>
              <span className="text-[10px] font-mono text-emerald-300 bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-500/30">
                168h Mission Window
              </span>
            </div>
            <div className="h-72 w-full">
              <ReactECharts option={barChartOption} style={{ height: '100%', width: '100%' }} />
            </div>
          </div>
        </div>

      </div>

      {/* Interactive WSM Sliders & Dynamic Ranking Section */}
      <div className="p-5 rounded-2xl bg-space-900/90 border border-cyan-500/30 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/20 pb-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-cyan-400" />
              Thử nghiệm Độ nhạy Thứ hạng theo Trọng số (Interactive WSM Sensitivity)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Thay đổi mức độ ưu tiên giữa An toàn địa hình và Năng lượng chiếu sáng để xem bảng xếp hạng tự động tái cấu trúc theo thời gian thực
            </p>
          </div>
          <button
            onClick={() => setWeights(DEFAULT_MCDA_WEIGHTS)}
            className="px-3 py-1 rounded-lg bg-space-800 hover:bg-space-700 text-xs text-cyan-300 border border-cyan-500/30 transition-colors"
          >
            Khôi phục trọng số mặc định NASA
          </button>
        </div>

        {/* Sliders Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-3 rounded-xl bg-space-950/70 border border-cyan-500/20 space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300">Độ dốc tiếp đất:</span>
              <span className="font-mono text-emerald-300 font-bold">{Math.round((weights.slope_safety ?? 0.35) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.05}
              max={0.60}
              step={0.05}
              value={weights.slope_safety ?? 0.35}
              onChange={(e) => setWeights({ ...weights, slope_safety: parseFloat(e.target.value) })}
              className="w-full h-1 bg-space-800 rounded appearance-none accent-cyan-400 cursor-pointer"
            />
          </div>

          <div className="p-3 rounded-xl bg-space-950/70 border border-cyan-500/20 space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300">Tỷ lệ chiếu sáng:</span>
              <span className="font-mono text-amber-300 font-bold">{Math.round((weights.sun_ratio ?? 0.25) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.05}
              max={0.60}
              step={0.05}
              value={weights.sun_ratio ?? 0.25}
              onChange={(e) => setWeights({ ...weights, sun_ratio: parseFloat(e.target.value) })}
              className="w-full h-1 bg-space-800 rounded appearance-none accent-amber-400 cursor-pointer"
            />
          </div>

          <div className="p-3 rounded-xl bg-space-950/70 border border-cyan-500/20 space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300">Liên lạc Trái Đất:</span>
              <span className="font-mono text-sky-300 font-bold">{Math.round((weights.earth_ratio ?? 0.15) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.05}
              max={0.60}
              step={0.05}
              value={weights.earth_ratio ?? 0.15}
              onChange={(e) => setWeights({ ...weights, earth_ratio: parseFloat(e.target.value) })}
              className="w-full h-1 bg-space-800 rounded appearance-none accent-sky-400 cursor-pointer"
            />
          </div>

          <div className="p-3 rounded-xl bg-space-950/70 border border-cyan-500/20 space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300">Độ nhẵn vi mô (TRI):</span>
              <span className="font-mono text-purple-300 font-bold">{Math.round((weights.tri_roughness ?? 0.15) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.05}
              max={0.60}
              step={0.05}
              value={weights.tri_roughness ?? 0.15}
              onChange={(e) => setWeights({ ...weights, tri_roughness: parseFloat(e.target.value) })}
              className="w-full h-1 bg-space-800 rounded appearance-none accent-purple-400 cursor-pointer"
            />
          </div>
        </div>

        {/* Dynamic Ranking Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-800 mt-2">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-cyan-500/20 text-slate-400 font-semibold bg-space-950">
                <th className="py-2.5 px-3">Thứ hạng</th>
                <th className="py-2.5 px-3">Địa điểm</th>
                <th className="py-2.5 px-3">Độ dốc (Slope)</th>
                <th className="py-2.5 px-3">Chiếu sáng (Sun)</th>
                <th className="py-2.5 px-3">Liên lạc (Earth)</th>
                <th className="py-2.5 px-3">Điểm tổng hợp MCDA</th>
                <th className="py-2.5 px-3">Đánh giá</th>
                <th className="py-2.5 px-3 text-right">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono">
              {evaluatedAllSites.map((item, idx) => {
                const c = item.candidate;
                const s = item.suitability;
                const isTop = idx === 0;

                return (
                  <tr
                    key={c.site_id}
                    onClick={() => handleInspectSite(c.site_id)}
                    className={`cursor-pointer transition-colors ${
                      isTop ? 'bg-cyan-950/40 font-semibold' : 'hover:bg-space-800/60'
                    }`}
                  >
                    <td className="py-3 px-3 text-cyan-300 font-bold flex items-center gap-1.5">
                      #{idx + 1}
                      {isTop && <Trophy className="w-3.5 h-3.5 text-amber-400 inline" />}
                    </td>
                    <td className="py-3 px-3 font-sans font-semibold text-white">
                      {c.displayName} <span className="text-[10px] text-slate-400 font-mono">({c.site_id.replace('SITE04_', '')})</span>
                    </td>
                    <td className="py-3 px-3">
                      <span className={c.slope_deg <= 5.0 ? 'text-emerald-400' : 'text-rose-400'}>
                        {c.slope_deg.toFixed(2)}°
                      </span>
                    </td>
                    <td className="py-3 px-3 text-amber-300">
                      {c.ranking_sample?.sun_ratio_pct ?? 100}%
                    </td>
                    <td className="py-3 px-3 text-sky-300">
                      {c.ranking_sample?.earth_ratio_pct ?? 100}%
                    </td>
                    <td className="py-3 px-3 text-cyan-300 font-bold">
                      {s.overall_mcda_score.value !== null ? s.overall_mcda_score.value.toFixed(4) : 'N/A'}
                    </td>
                    <td className="py-3 px-3 font-sans">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-950 text-amber-300 border border-amber-500/40">
                        CONDITIONAL
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-sans">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleInspectSite(c.site_id);
                        }}
                        className="py-1 px-2.5 rounded-lg bg-space-800 hover:bg-cyan-600 text-slate-300 hover:text-white transition-colors text-[11px] inline-flex items-center gap-1"
                      >
                        <span>Xem</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
};
