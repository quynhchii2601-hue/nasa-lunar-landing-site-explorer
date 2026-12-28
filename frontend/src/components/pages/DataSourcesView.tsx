import React from 'react';
import { 
  Database, 
  CheckCircle2, 
  ArrowRight, 
  ShieldCheck, 
  AlertTriangle, 
  FileSpreadsheet, 
  Layers, 
  ExternalLink,
  BookOpen,
  Cpu,
  Globe
} from 'lucide-react';

export const DataSourcesView: React.FC = () => {
  const sources = [
    {
      title: 'LOLA 5m DEM',
      type: 'Mô hình Độ cao Số (Digital Elevation Model)',
      desc: 'Dữ liệu độ cao laser quét thực địa từ thiết bị Lunar Orbiter Laser Altimeter (LOLA) trên tàu LRO (Lunar Reconnaissance Orbiter). Cung cấp ma trận độ cao độ phân giải siêu nét 5 mét/pixel.',
      provider: 'NASA Goddard / LRO Team',
      status: 'Đã tích hợp Offline',
      res: '5.0 m/pixel GeoTIFF',
      link: 'https://pds-geosciences.wustl.edu/missions/lro/lola.htm'
    },
    {
      title: 'LROC NAC / WAC',
      type: 'Ảnh quang học độ phân giải cao',
      desc: 'Ảnh quang học đa phổ và camera góc hẹp NAC (Narrow Angle Camera) từ LROC phục vụ đối chiếu trắc diện bóng đổ, kết cấu địa chất regolith và bề mặt bãi đáp thực tế.',
      provider: 'NASA / Arizona State University (ASU)',
      status: 'Đã tích hợp WAC ROI',
      res: 'WAC 100m + NAC ROI',
      link: 'https://www.lroc.asu.edu/'
    },
    {
      title: 'JPL Horizons DE421',
      type: 'Dữ liệu Quỹ đạo Thiên văn chính xác cao',
      desc: 'Dịch vụ Ephemeris từ Phòng Thí nghiệm Sức đẩy Phản lực (JPL) của NASA, cung cấp vector vị trí Mặt Trời, Trái Đất và Mặt Trăng theo hệ quy chiếu MOON_ME từng phút.',
      provider: 'NASA / Caltech JPL',
      status: 'API Quant 4 + Cache',
      res: 'Độ chính xác mili-arcsec',
      link: 'https://ssd.jpl.nasa.gov/horizons/'
    },
    {
      title: 'NASA Moon Trek WMTS',
      type: 'Dịch vụ Bản đồ Trực tuyến (Web Map Tile Service)',
      desc: 'Giao thức WMTS tiêu chuẩn OGC trực tiếp từ cổng dữ liệu NASA Solar System Treks, cung cấp lớp phủ bản đồ toàn cầu và hình chiếu cực Nam thời gian thực.',
      provider: 'NASA JPL Solar System Treks',
      status: 'Kết nối Trực tiếp Live',
      res: 'Global 303 PPD Tile',
      link: 'https://trek.nasa.gov/moon/'
    },
  ];

  const pipelineSteps = [
    { step: '01', name: 'Dữ liệu Gốc', desc: 'LOLA 5m DEM & JPL Horizons DE421' },
    { step: '02', name: 'Sàng lọc Địa hình', desc: 'Tính Slope (Horn 1981) & TRI (Riley 1999)' },
    { step: '03', name: 'Lọc Bãi đáp', desc: 'Footprint 50m, dốc ≤10°, tách rời ≥750m' },
    { step: '04', name: 'Raytracing 360°', desc: 'Quét tia che khuất chân trời bán kính 12km' },
    { step: '05', name: 'Thiên văn Thời gian', desc: 'Mô phỏng Sun/Earth LOS qua 168 giờ' },
    { step: '06', name: 'Xếp hạng MCDA', desc: 'Weighted Sum Model hỗ trợ quyết định' },
  ];

  const filesList = [
    { file: 'Site04_final_adj_5mpp_surf.tif', desc: 'DEM 5m gốc của NASA cho Artemis Site 04 Shackleton', source: 'NASA LRO PDS', format: 'GeoTIFF (120 MB)', status: 'Sẵn sàng' },
    { file: 'candidates_filtered.csv', desc: 'Tọa độ và thông số 8 bãi đáp tối ưu sau sàng lọc', source: 'lunar_model/candidates.py', format: 'CSV', status: 'Sẵn sàng' },
    { file: 'horizon_profile_c86.csv', desc: 'Góc che khuất chân trời 360 hướng cho bãi đáp C86', source: 'lunar_model/horizon.py', format: 'CSV', status: 'Sẵn sàng' },
    { file: 'ephemeris_2026_nov.csv', desc: 'Vector vị trí Sun/Earth 11/2026 từ JPL Horizons', source: 'NASA JPL DE421', format: 'CSV', status: 'Sẵn sàng' },
    { file: 'mcda_ranking_results.csv', desc: 'Kết quả xếp hạng đa tiêu chí WSM và phân tích độ nhạy', source: 'lunar_model/optimization.py', format: 'CSV', status: 'Sẵn sàng' },
  ];

  return (
    <div className="relative w-full h-[calc(100vh-62px)] bg-space-950 p-4 md:p-6 overflow-y-auto space-y-6 text-xs text-slate-200">
      
      {/* Title Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-cyan-500/20 pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-cyan-950/80 border border-cyan-500/30 text-cyan-400">
            <Database className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg md:text-xl font-bold text-white tracking-wide">
              Nguồn Dữ liệu & Phương pháp Khoa học (Data Provenance & Methodology)
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Minh bạch 100% xuất xứ dữ liệu, quy trình thuật toán xử lý không gian và các giả định vật lý của dự án Lunar South Pole Explorer.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-full text-xs font-mono bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            Xác thực Khoa học (Rigorous Provenance)
          </span>
        </div>
      </div>

      {/* Provenance Origin Narrative: Giải đáp thắc mắc 8 vị trí */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-cyan-950/50 via-space-900 to-space-950 border border-cyan-500/30 shadow-xl space-y-3">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <Cpu className="w-4 h-4 text-cyan-400" />
          Xuất xứ và Phương pháp Sàng lọc 8 Bãi đáp Ứng viên (Site Selection Provenance)
        </h2>
        <div className="text-xs text-slate-300 leading-relaxed space-y-2">
          <p>
            <b>1. Dữ liệu NASA cung cấp:</b> NASA công bố danh sách 13 vùng ứng viên hạ cánh rộng lớn (mỗi vùng có diện tích khoảng 15 × 15 km) cho chiến dịch Artemis III, trong đó <b>Vùng ứng viên 04 (Candidate Region 04)</b> là gờ nối miệng hố Shackleton (Shackleton Connecting Ridge). NASA cung cấp tệp mô hình độ cao số gốc <code>Site04_final_adj_5mpp_surf.tif</code> với độ phân giải siêu cao 5 m/pixel.
          </p>
          <p>
            <b>2. Thuật toán của chúng tôi:</b> Toàn bộ vùng 15 × 15 km chứa hàng triệu điểm raster. Hệ thống của chúng tôi (trong module <code>lunar_model/candidates.py</code>) đã triển khai thuật toán tự động quét không gian:
          </p>
          <ul className="list-disc list-inside space-y-1 text-slate-300 pl-2">
            <li>Đánh giá footprint bãi đáp tròn đường kính <b>50 mét</b> (đủ diện tích tiếp đất cho tàu Starship HLS hoặc Blue Origin Blue Moon).</li>
            <li>Sàng lọc các ô có <b>độ dốc địa hình ≤ 5° – 10°</b> (giới hạn an toàn chống lật tàu).</li>
            <li>Độ gồ ghề vi mô TRI (Terrain Ruggedness Index) thấp để giảm nguy cơ va chạm đá tảng.</li>
            <li>Áp dụng khoảng cách tách rời không gian <b>≥ 750 mét</b> giữa các điểm để chọn ra <b>8 bãi đáp độc lập tiêu biểu nhất</b> đại diện cho toàn bộ dải gờ Shackleton.</li>
          </ul>
          <p className="text-cyan-200">
            👉 Do đó, các mã tên như <code>SITE04_R1641_C86</code> chính là tọa độ <b>Hàng (Row 1641) và Cột (Col 86)</b> trên ma trận raster 5m chuẩn của NASA.
          </p>
        </div>
      </div>

      {/* 4 Primary Data Sources Cards */}
      <div className="space-y-3">
        <div className="font-bold text-white text-sm flex items-center gap-2">
          <Layers className="w-4 h-4 text-cyan-400" /> 4 Nguồn Dữ liệu Gốc từ NASA & JPL
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {sources.map((src) => (
            <div 
              key={src.title} 
              className="p-4 rounded-2xl bg-space-900/80 border border-cyan-500/25 flex flex-col justify-between shadow-xl hover:border-cyan-500/50 transition-all group"
            >
              <div>
                <div className="flex justify-between items-start mb-2">
                  <span className="font-bold text-sm text-white group-hover:text-cyan-300 transition-colors">
                    {src.title}
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-space-950 text-cyan-300 border border-cyan-500/30">
                    {src.res}
                  </span>
                </div>
                <div className="text-[11px] font-semibold text-sky-400 mb-2">{src.type}</div>
                <p className="text-slate-300 text-[11px] leading-relaxed mb-4">{src.desc}</p>
              </div>

              <div className="pt-3 border-t border-slate-800 flex flex-col gap-2">
                <div className="flex justify-between items-center text-[10px]">
                  <span className="text-slate-400 font-medium">{src.provider}</span>
                  <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                    <CheckCircle2 className="w-3 h-3" /> {src.status}
                  </span>
                </div>
                <a
                  href={src.link}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300 hover:underline pt-1"
                >
                  <span>Truy cập Cổng dữ liệu NASA</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Data Pipeline Flow */}
      <div className="p-5 rounded-2xl bg-space-900/90 border border-cyan-500/30 shadow-xl space-y-3">
        <div className="font-bold text-white text-sm flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-cyan-400" /> Quy trình Xử lý Dữ liệu Khoa học (End-to-End Scientific Pipeline)
        </div>
        
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2 pt-1">
          {pipelineSteps.map((step, idx) => (
            <div key={step.name} className="p-3 rounded-xl bg-space-950/80 border border-cyan-500/20 text-center flex flex-col justify-between">
              <div>
                <span className="font-mono text-[10px] font-bold text-cyan-400 block mb-1">BƯỚC {step.step}</span>
                <div className="font-bold text-white text-xs mb-1">{step.name}</div>
              </div>
              <div className="text-[10px] text-slate-400 mt-1">{step.desc}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Artifact Files & Scientific Assumptions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        
        {/* Table of Artifacts */}
        <div className="lg:col-span-2 p-5 rounded-2xl bg-space-900/90 border border-cyan-500/30 shadow-xl space-y-3">
          <div className="font-bold text-white text-sm flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-cyan-400" /> Bảng Hồ sơ Tệp Dữ liệu Khoa học (Data Artifacts)
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full text-left font-mono text-[11px]">
              <thead className="bg-space-950 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2.5 px-3">Tên tệp</th>
                  <th className="py-2.5 px-3 font-sans">Nội dung khoa học</th>
                  <th className="py-2.5 px-3">Nguồn gốc</th>
                  <th className="py-2.5 px-3">Định dạng</th>
                  <th className="py-2.5 px-3 text-right">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filesList.map((f) => (
                  <tr key={f.file} className="hover:bg-space-800/40">
                    <td className="py-2 px-3 font-bold text-cyan-300">{f.file}</td>
                    <td className="py-2 px-3 text-slate-300 font-sans">{f.desc}</td>
                    <td className="py-2 px-3 text-slate-400">{f.source}</td>
                    <td className="py-2 px-3 text-slate-400">{f.format}</td>
                    <td className="py-2 px-3 text-emerald-400 font-sans text-right">✔ {f.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Scientific Caveats & Mathematical Rigor */}
        <div className="p-5 rounded-2xl bg-space-900/90 border border-amber-500/40 shadow-xl flex flex-col justify-between space-y-3">
          <div className="space-y-3">
            <div className="font-bold text-amber-300 flex items-center gap-2 text-sm border-b border-amber-500/20 pb-2">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <span>Các Giả định Vật lý Bắt buộc</span>
            </div>
            <ul className="space-y-2 text-slate-300 text-[11px] list-disc list-inside leading-relaxed">
              <li>
                <strong className="text-white">Giới hạn địa hình quét tia 12 km:</strong> Do giới hạn kích thước DEM 15×15 km của Site 04, các đỉnh núi xa ngoài 12 km được áp dụng mô hình trần địa hình 12.000m (Conditional Result).
              </li>
              <li>
                <strong className="text-white">Hệ quy chiếu chuẩn xác:</strong> Quỹ đạo tính theo hệ tọa độ MOON_ME (Mean Earth / Polar Axis) và bán kính chuẩn của Mặt Trăng R = 1.737.400 m.
              </li>
              <li>
                <strong className="text-white">Tính trung thực khoa học:</strong> Hệ thống không bịa đặt số liệu hay nội suy giả tạo khi thiếu mẫu; các trạng thái chưa đủ căn cứ đều được dán nhãn rõ ràng là <code>UNKNOWN</code> hoặc <code>CONDITIONAL</code>.
              </li>
            </ul>
          </div>

          <div className="p-3 rounded-xl bg-space-950 border border-cyan-500/20 text-[10px] text-slate-400 leading-relaxed">
            Hệ thống tính toán vận hành hoàn toàn bởi Python Backend với các thuật toán tối ưu hóa vector Numpy. Giao diện người dùng đóng vai trò lớp trực quan hóa tương tác.
          </div>
        </div>

      </div>

    </div>
  );
};
