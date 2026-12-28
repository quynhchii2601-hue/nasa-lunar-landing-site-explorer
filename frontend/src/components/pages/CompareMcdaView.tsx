import React, { useState } from 'react';
import { Sliders, Trophy, Calendar, BarChart3, Download, Check, AlertTriangle } from 'lucide-react';
import { CandidateSite } from '../../types';
import { assetUrl } from '../../services/assetUrl';

interface CompareMcdaViewProps {
  candidates: CandidateSite[];
  selectedSite: CandidateSite | null;
  onSelectSite: (siteId: string) => void;
}

export const CompareMcdaView: React.FC<CompareMcdaViewProps> = ({
  candidates,
  selectedSite,
  onSelectSite,
}) => {
  const [weightProfile, setWeightProfile] = useState<'default' | 'terrain' | 'sun'>('default');

  // Exact ranking data from ranking.csv
  const rankingList = [
    { rank: 1, site: 'C86', date: '21/11/2026 00:00', sun: '100%', earth: '100%', slope: '3,1314', tri: '0,1292', mcda: '0,967393', status: 'Đạt (tốt nhất)' },
    { rank: 2, site: 'C86', date: '22/11/2026 00:00', sun: '100%', earth: '100%', slope: '3,1314', tri: '0,1292', mcda: '0,967393', status: 'Đạt' },
    { rank: 3, site: 'C86', date: '23/11/2026 00:00', sun: '100%', earth: '99,4%', slope: '3,1314', tri: '0,1292', mcda: '0,965310', status: 'Đạt' },
    { rank: 4, site: 'C386', date: '19/11/2026 00:00', sun: '99,4%', earth: '100%', slope: '4,0815', tri: '0,2232', mcda: '0,954870', status: 'Đạt' },
    { rank: 5, site: 'C91', date: '20/11/2026 00:00', sun: '100%', earth: '100%', slope: '4,2125', tri: '0,3707', mcda: '0,954168', status: 'Đạt' },
    { rank: 6, site: 'C91', date: '21/11/2026 00:00', sun: '100%', earth: '100%', slope: '4,2125', tri: '0,3707', mcda: '0,954168', status: 'Đạt' },
    { rank: 7, site: 'C91', date: '22/11/2026 00:00', sun: '100%', earth: '100%', slope: '4,2125', tri: '0,3707', mcda: '0,954168', status: 'Đạt' },
    { rank: 8, site: 'C386', date: '18/11/2026 00:00', sun: '100%', earth: '96,4%', slope: '4,0815', tri: '0,2232', mcda: '0,944453', status: 'Đạt' },
  ];

  return (
    <div className="relative w-full h-[calc(100vh-62px)] bg-space-950 p-4 flex gap-4 overflow-hidden">
      {/* Left Filter & Weight Configuration */}
      <div className="w-80 glass-panel rounded-2xl p-4 flex flex-col justify-between border border-nasa-border/40 shadow-2xl flex-shrink-0 text-xs">
        <div className="space-y-4">
          <div className="flex items-center gap-2 border-b border-nasa-border/20 pb-3">
            <Sliders className="w-4 h-4 text-nasa-blue" />
            <h2 className="text-sm font-semibold text-white">Thiết lập so sánh & MCDA</h2>
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-slate-300 font-medium mb-1 block">Ngưỡng chiếu sáng tối thiểu</label>
              <select className="w-full bg-space-900 border border-nasa-border/40 rounded-xl px-3 py-2 text-white">
                <option>≥ 60%</option>
                <option>≥ 80%</option>
                <option>≥ 100%</option>
              </select>
            </div>

            <div>
              <label className="text-slate-300 font-medium mb-1 block">Ngưỡng Earth LOS tối thiểu</label>
              <select className="w-full bg-space-900 border border-nasa-border/40 rounded-xl px-3 py-2 text-white">
                <option>≥ 100% (liên tục)</option>
                <option>≥ 90%</option>
              </select>
            </div>

            <div>
              <label className="text-slate-300 font-medium mb-1 block">Slope tối đa</label>
              <select className="w-full bg-space-900 border border-nasa-border/40 rounded-xl px-3 py-2 text-white">
                <option>≤ 5,0° (tiêu chuẩn hạ cánh)</option>
                <option>≤ 3,5° (an toàn cao)</option>
                <option>≤ 10,0° (ràng buộc tối đa)</option>
              </select>
            </div>

            <div>
              <label className="text-slate-300 font-medium mb-1 block">Thời gian tối tối đa</label>
              <select className="w-full bg-space-900 border border-nasa-border/40 rounded-xl px-3 py-2 text-white">
                <option>≤ 0 giờ (không gián đoạn)</option>
                <option>≤ 12 giờ</option>
                <option>≤ 24 giờ</option>
              </select>
            </div>

            {/* Weights Selector */}
            <div className="pt-2 border-t border-nasa-border/20 space-y-2">
              <span className="text-slate-300 font-semibold block">Trọng số MCDA</span>
              <div className="space-y-1.5">
                <label className="flex items-start gap-2 p-2 rounded-xl bg-space-900/80 border border-nasa-border/30 cursor-pointer">
                  <input
                    type="radio"
                    name="weights"
                    checked={weightProfile === 'default'}
                    onChange={() => setWeightProfile('default')}
                    className="mt-0.5 text-nasa-blue"
                  />
                  <div>
                    <div className="font-semibold text-white">Mặc định (cân bằng)</div>
                    <div className="text-[10px] text-slate-400">Sun 0.35 · Earth LOS 0.35 · Slope 0.20 · TRI 0.10</div>
                  </div>
                </label>

                <label className="flex items-start gap-2 p-2 rounded-xl bg-space-900/80 border border-nasa-border/30 cursor-pointer">
                  <input
                    type="radio"
                    name="weights"
                    checked={weightProfile === 'terrain'}
                    onChange={() => setWeightProfile('terrain')}
                    className="mt-0.5 text-nasa-blue"
                  />
                  <div>
                    <div className="font-semibold text-white">Ưu tiên địa hình</div>
                    <div className="text-[10px] text-slate-400">Sun 0.25 · Earth LOS 0.25 · Slope 0.35 · TRI 0.15</div>
                  </div>
                </label>

                <label className="flex items-start gap-2 p-2 rounded-xl bg-space-900/80 border border-nasa-border/30 cursor-pointer">
                  <input
                    type="radio"
                    name="weights"
                    checked={weightProfile === 'sun'}
                    onChange={() => setWeightProfile('sun')}
                    className="mt-0.5 text-nasa-blue"
                  />
                  <div>
                    <div className="font-semibold text-white">Ưu tiên ánh sáng</div>
                    <div className="text-[10px] text-slate-400">Sun 0.50 · Earth LOS 0.30 · Slope 0.10 · TRI 0.10</div>
                  </div>
                </label>
              </div>
            </div>
          </div>
        </div>

        <button className="w-full bg-gradient-to-r from-nasa-blue to-blue-600 hover:from-blue-600 text-white font-semibold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-blue-600/30">
          <span>Cập nhật so sánh</span>
        </button>
      </div>

      {/* Main Ranking and Charts */}
      <div className="flex-1 glass-panel rounded-2xl p-4 flex flex-col justify-between border border-nasa-border/40 overflow-y-auto shadow-2xl text-xs space-y-4">
        {/* Top Winner Card */}
        <div className="grid grid-cols-3 gap-3">
          <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 flex items-center gap-3">
            <Trophy className="w-7 h-7 text-nasa-green" />
            <div>
              <div className="text-[11px] text-emerald-300">Kịch bản dẫn đầu (tối ưu)</div>
              <div className="text-xl font-extrabold text-nasa-green">C86</div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-space-900/80 border border-nasa-border/30 flex items-center gap-3">
            <Calendar className="w-6 h-6 text-nasa-blue" />
            <div>
              <div className="text-[11px] text-slate-400">Ngày bắt đầu nhiệm vụ</div>
              <div className="text-sm font-bold text-white font-mono">21/11/2026 00:00 UTC</div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-space-900/80 border border-nasa-border/30 flex items-center gap-3">
            <BarChart3 className="w-6 h-6 text-amber-400" />
            <div>
              <div className="text-[11px] text-slate-400">Điểm tổng hợp MCDA</div>
              <div className="text-xl font-extrabold text-amber-400 font-mono">0,967393</div>
            </div>
          </div>
        </div>

        {/* Ranking Table */}
        <div className="glass-panel-subtle rounded-xl p-3 border border-nasa-border/20 flex-1">
          <div className="flex justify-between items-center mb-2">
            <span className="font-semibold text-white">Bảng xếp hạng các kịch bản hạ cánh ứng viên</span>
            <button
              onClick={() => {
                const link = document.createElement('a');
                link.href = assetUrl('data/ranking.csv');
                link.download = 'mcda_ranking.csv';
                link.click();
              }}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-space-800 hover:bg-space-700 border border-nasa-border/30 text-white text-[11px]"
            >
              <Download className="w-3.5 h-3.5 text-nasa-blue" />
              <span>Xuất CSV</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-nasa-border/30 text-slate-400 text-[11px]">
                  <th className="py-1.5 px-2">#</th>
                  <th className="py-1.5 px-2">Địa điểm</th>
                  <th className="py-1.5 px-2">Ngày bắt đầu (UTC)</th>
                  <th className="py-1.5 px-2">Sun</th>
                  <th className="py-1.5 px-2">Earth LOS</th>
                  <th className="py-1.5 px-2">Slope max</th>
                  <th className="py-1.5 px-2">TRI (m)</th>
                  <th className="py-1.5 px-2">MCDA</th>
                  <th className="py-1.5 px-2">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-nasa-border/10 font-mono text-[11px]">
                {rankingList.map((row) => (
                  <tr
                    key={`${row.rank}-${row.site}-${row.date}`}
                    className={`hover:bg-space-800/50 cursor-pointer ${
                      row.rank === 1 ? 'bg-emerald-950/30' : ''
                    }`}
                  >
                    <td className="py-2 px-2 text-slate-400 font-bold">{row.rank}</td>
                    <td className="py-2 px-2 font-bold text-white">{row.site}</td>
                    <td className="py-2 px-2 text-slate-300">{row.date}</td>
                    <td className="py-2 px-2 text-amber-400">{row.sun}</td>
                    <td className="py-2 px-2 text-sky-400">{row.earth}</td>
                    <td className="py-2 px-2 text-slate-200">{row.slope}°</td>
                    <td className="py-2 px-2 text-slate-300">{row.tri}</td>
                    <td className="py-2 px-2 font-bold text-nasa-green">{row.mcda}</td>
                    <td className="py-2 px-2">
                      <span className="flex items-center gap-1 text-emerald-400 font-sans">
                        <Check className="w-3.5 h-3.5" /> {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bottom Breakdown Chart & Insights */}
        <div className="grid grid-cols-2 gap-4">
          {/* Stacked Bar Chart Breakdown */}
          <div className="glass-panel-subtle rounded-xl p-3 border border-nasa-border/20">
            <div className="text-xs font-semibold text-slate-200 mb-2">Thành phần điểm MCDA (Top 4)</div>
            <div className="space-y-2">
              {[
                { name: 'C86 (21/11)', sun: 0.338, earth: 0.339, slope: 0.194, tri: 0.096, total: '0,967' },
                { name: 'C86 (22/11)', sun: 0.338, earth: 0.339, slope: 0.194, tri: 0.096, total: '0,967' },
                { name: 'C386 (19/11)', sun: 0.350, earth: 0.351, slope: 0.157, tri: 0.093, total: '0,955' },
                { name: 'C91 (20/11)', sun: 0.350, earth: 0.351, slope: 0.156, tri: 0.092, total: '0,954' },
              ].map((item) => (
                <div key={item.name} className="flex items-center gap-2 text-[11px]">
                  <span className="w-24 text-slate-300 font-mono text-[10px]">{item.name}</span>
                  <div className="flex-1 h-4 rounded overflow-hidden flex bg-space-900 border border-slate-700/50 font-mono text-[9px] text-black font-bold text-center">
                    <div style={{ width: `${item.sun * 100}%` }} className="bg-sky-400" title="Sun">0.34</div>
                    <div style={{ width: `${item.earth * 100}%` }} className="bg-emerald-400" title="Earth">0.34</div>
                    <div style={{ width: `${item.slope * 100}%` }} className="bg-amber-400" title="Slope">0.19</div>
                    <div style={{ width: `${item.tri * 100}%` }} className="bg-purple-400" title="TRI">0.10</div>
                  </div>
                  <span className="w-12 text-right font-bold text-nasa-green font-mono">{item.total}</span>
                </div>
              ))}
            </div>
            <div className="flex justify-center gap-3 text-[10px] text-slate-400 mt-2">
              <span className="flex items-center gap-1"><span className="w-2 h-2 bg-sky-400 rounded-xs" /> Sun (0,35)</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 bg-emerald-400 rounded-xs" /> Earth (0,35)</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 bg-amber-400 rounded-xs" /> Slope (0,20)</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 bg-purple-400 rounded-xs" /> TRI (0,10)</span>
            </div>
          </div>

          {/* Key Insights & Scientific Caveat */}
          <div className="glass-panel-subtle rounded-xl p-3 border border-nasa-border/20 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-200">Nhận định khoa học chính</div>
              <ul className="space-y-1 text-slate-300 text-[11px]">
                <li className="flex items-start gap-1.5">
                  <span className="text-nasa-green font-bold">✔</span>
                  <span>C86 là ứng viên dẫn đầu với điểm MCDA 0,967393 nhờ slope cực phẳng (3,13°) và 100% chiếu sáng.</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="text-nasa-green font-bold">✔</span>
                  <span>Các kịch bản C86 liên tiếp từ 21/11 đến 23/11 đều duy trì trạng thái khả thi xuất sắc.</span>
                </li>
              </ul>
            </div>

            <div className="p-2 rounded-lg bg-amber-950/40 border border-amber-500/30 text-amber-300 text-[10px] flex items-center gap-2 mt-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
              <span>
                Lưu ý: Kết quả MCDA là công cụ hỗ trợ trong tập ứng viên đã khảo sát, không thay thế cho chứng nhận an toàn hạ cánh của NASA.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
