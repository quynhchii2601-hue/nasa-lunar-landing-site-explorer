import React, { useEffect, useState } from 'react';
import { Calendar, Search, Download, AlertTriangle, Clock } from 'lucide-react';
import { plannerApi, PlannerConfig, PlannerJob, PlanResult, PlanConstraints } from '../../services/plannerApi';
import { DaylightPlannerPage } from './DaylightPlannerPage';

const initialConstraints: PlanConstraints = {
  min_sun_ratio_pct: 100, min_earth_ratio_pct: 100, max_slope_deg: 10,
  max_tri_value: 8, max_dark_hours: 0, max_comm_gap_hours: 0,
};
const inputClass = 'w-full rounded-lg border border-cyan-500/25 bg-space-950 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-cyan-500';

// An explicit fixed offset makes the input independent of the browser timezone.
function toUtc(value: string, zone: string) {
  const date = new Date(`${value}:00${zone === 'ICT' ? '+07:00' : 'Z'}`);
  if (!Number.isFinite(date.getTime())) throw new Error('Ngày giờ không hợp lệ');
  return date.toISOString().replace('.000Z', 'Z');
}

const MissionWindowPlanner: React.FC = () => {
  const [searchWindow, setSearchWindow] = useState(false);
  const [start, setStart] = useState('2026-11-21T00:00');
  const [end, setEnd] = useState('2026-11-22T00:00');
  const [zone, setZone] = useState('UTC');
  const [hours, setHours] = useState(168);
  const [step, setStep] = useState(60);
  const [searchStep, setSearchStep] = useState(60);
  const [model, setModel] = useState('conditional');
  const [constraints, setConstraints] = useState<PlanConstraints>(initialConstraints);
  const [config, setConfig] = useState<PlannerConfig | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [jobId, setJobId] = useState(() => sessionStorage.getItem('nasa-planner-job') || '');
  const [result, setResult] = useState<PlanResult | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    plannerApi<PlannerConfig>('config', {signal: abort.signal}).then(setConfig).catch(err => {
      if (!abort.signal.aborted) setError(err.message);
    });
    return () => abort.abort();
  }, [retry]);

  useEffect(() => {
    if (!jobId) return;
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    setBusy(true);
    const poll = async () => {
      try {
        const job = await plannerApi<PlannerJob>(`jobs/${jobId}`, {signal: abort.signal});
        if (abort.signal.aborted) return;
        setMessage(job.message || 'Đang tính toán');
        if (job.status === 'completed') {
          setResult(job.result || null); setBusy(false);
          sessionStorage.removeItem('nasa-planner-job');
        } else if (job.status === 'failed') {
          setError(job.error || 'Không tính được phương án'); setBusy(false);
          sessionStorage.removeItem('nasa-planner-job');
        } else timer = setTimeout(poll, 1500);
      } catch (err) {
        if (!abort.signal.aborted) {
          setError((err as Error).message); setBusy(false);
        }
      }
    };
    poll();
    return () => { abort.abort(); clearTimeout(timer); };
  }, [jobId, retry]);

  const formatTime = (utc: string) => new Intl.DateTimeFormat('vi-VN', {
    timeZone: zone === 'ICT' ? 'Asia/Ho_Chi_Minh' : 'UTC', dateStyle: 'short', timeStyle: 'short',
    hourCycle: 'h23',
  }).format(new Date(utc)) + (zone === 'ICT' ? ' UTC+7' : ' UTC');

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(''); setResult(null); setBusy(true); setMessage('Đang gửi yêu cầu');
    try {
      const payload = {
        start_utc: toUtc(start, zone), end_utc: toUtc(searchWindow ? end : start, zone),
        mission_hours: hours, step_minutes: step, search_step_minutes: searchStep,
        result_mode: model, constraints,
      };
      const job = await plannerApi<PlannerJob>('jobs', {
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(payload),
      });
      sessionStorage.setItem('nasa-planner-job', job.job_id); setJobId(job.job_id);
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }

  function exportResult() {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = 'nasa-mission-plan.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const fields: [keyof PlanConstraints, string, string, number][] = [
    ['min_sun_ratio_pct', 'Có nắng tối thiểu (%)', '0.1', 100],
    ['min_earth_ratio_pct', 'Earth LOS tối thiểu (%)', '0.1', 100],
    ['max_dark_hours', 'Tối liên tục tối đa (giờ)', '0.1', 10000],
    ['max_comm_gap_hours', 'Mất LOS liên tục tối đa (giờ)', '0.1', 10000],
    ['max_slope_deg', 'Độ dốc tối đa (°)', '0.1', 90],
    ['max_tri_value', 'TRI tối đa (m)', '0.1', 10000],
  ];
  const best = result?.ranking[0];
  return (
    <div className="h-full overflow-y-auto bg-space-950 p-4 md:p-6 text-slate-100">
      <div className="mx-auto max-w-7xl space-y-5">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold"><Calendar className="text-cyan-400" />Tìm vị trí và giờ bắt đầu thuận lợi</h2>
          <p className="mt-2 text-sm text-slate-400">So sánh các ứng viên Site04 trong toàn bộ thời gian nhiệm vụ, theo ngày giờ và ngưỡng bạn chọn.</p>
        </div>
        <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          <form onSubmit={submit} className="space-y-4 rounded-2xl border border-cyan-500/20 bg-space-900/80 p-5">
            <fieldset disabled={busy} className="space-y-4 disabled:opacity-60">
              <label className="block text-sm">Cách tìm
                <select className={inputClass} value={searchWindow ? 'window' : 'fixed'} onChange={e => setSearchWindow(e.target.value === 'window')}>
                  <option value="fixed">So sánh vị trí tại ngày giờ đã chọn</option>
                  <option value="window">Tìm cả giờ bắt đầu và vị trí tốt nhất</option>
                </select>
              </label>
              <label className="block text-sm">Múi giờ nhập và hiển thị
                <select className={inputClass} value={zone} onChange={e => setZone(e.target.value)}>
                  <option value="UTC">UTC</option><option value="ICT">Việt Nam (UTC+7)</option>
                </select>
              </label>
              <label className="block text-sm">{searchWindow ? 'Giờ bắt đầu sớm nhất' : 'Ngày giờ bắt đầu'}
                <input required type="datetime-local" step={60} min="1900-01-01T00:00" max="2100-12-31T23:59" className={inputClass} value={start} onChange={e => setStart(e.target.value)} />
              </label>
              {searchWindow && <label className="block text-sm">Giờ bắt đầu muộn nhất (bao gồm)
                <input required type="datetime-local" step={60} min={start} className={inputClass} value={end} onChange={e => setEnd(e.target.value)} />
              </label>}
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm">Thời lượng (giờ)
                  <input required type="number" min={1} max={336} step={1} className={inputClass} value={hours} onChange={e => setHours(e.target.valueAsNumber)} />
                </label>
                <label className="text-sm">Bước lấy mẫu
                  <select className={inputClass} value={step} onChange={e => setStep(Number(e.target.value))}>
                    {[60, 30, 15].map(v => <option key={v} value={v}>{v} phút</option>)}
                  </select>
                </label>
              </div>
              {searchWindow && <label className="block text-sm">Thử giờ bắt đầu mỗi
                <select className={inputClass} value={searchStep} onChange={e => setSearchStep(Number(e.target.value))}>
                  {[60, 120, 360, 1440].map(v => <option key={v} value={v}>{v/60} giờ</option>)}
                </select>
              </label>}
              <label className="block text-sm">Mô hình địa hình
                <select className={inputClass} value={model} onChange={e => setModel(e.target.value)}>
                  <option value="conditional">Có điều kiện: trần địa hình 12 km</option>
                  <option value="strict">Strict: giữ unknown khi thiếu chứng cứ</option>
                </select>
              </label>
              <div className="border-t border-slate-700 pt-3">
                <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
                  <span>Điều kiện cần đạt</span>
                  <button type="button" className="text-xs text-cyan-300 underline" onClick={() => setConstraints(initialConstraints)}>Nắng + LOS 100% mẫu</button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {fields.map(([key, label, increment, max]) => <label key={key} className="text-xs text-slate-300">{label}
                    <input required type="number" min={0} max={max} step={increment} className={inputClass} value={constraints[key]} onChange={e => setConstraints({...constraints, [key]: e.target.valueAsNumber})} />
                  </label>)}
                </div>
              </div>
              <button disabled={!config} className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 py-3 font-semibold hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-50"><Search size={17} />{searchWindow ? 'Tìm giờ và vị trí phù hợp' : 'So sánh các vị trí'}</button>
            </fieldset>
          </form>

          <section className="min-w-0 space-y-4" aria-live="polite">
            <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-4 text-sm text-amber-200">
              <p className="flex gap-2 font-medium"><AlertTriangle size={18} className="shrink-0" />Kết quả nghiên cứu có điều kiện</p>
              <p className="mt-2 leading-relaxed">100% nghĩa là đạt ở mọi mẫu trong khoảng nhiệm vụ; không bảo đảm giữa các mẫu. Earth LOS là khả năng nhìn thấy Trái Đất theo hình học. Kết quả chưa xác nhận an toàn hạ cánh hay chất lượng liên lạc thực tế.</p>
            </div>
            {config && <p className="text-xs leading-relaxed text-slate-400">
              Có {config.sites.length} ứng viên. Ephemeris lưu sẵn: {formatTime(config.cached_coverage_utc[0])} – {formatTime(config.cached_coverage_utc[1])}, bước {config.cached_step_minutes} phút; toàn bộ nhiệm vụ phải được phủ.
              {config.online_enabled ? ' Ngày giờ hoặc bước mẫu khác sẽ được lấy từ JPL khi cần, có thể mất vài phút.' : ' Máy chủ đang offline; yêu cầu thiếu mẫu sẽ báo lỗi, không thay bằng ngày khác.'}
            </p>}
            {error && <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/20 p-4 text-sm text-rose-200">
              <p>{error}</p><button type="button" onClick={() => {setError(''); setRetry(v => v+1);}} className="mt-2 underline">Kết nối lại / xem tiến độ</button>
            </div>}
            {busy && <div className="flex items-center gap-3 rounded-xl border border-cyan-500/30 p-5 text-cyan-200"><Clock className="animate-pulse" size={20} />{message}</div>}
            {!result && !busy && <div className="rounded-xl border border-slate-700 p-8 text-sm leading-relaxed text-slate-400">Nhập ngày giờ cụ thể để tìm vị trí, hoặc chọn khoảng thời gian để so sánh nhiều giờ bắt đầu. Các phương án không đủ dữ liệu sẽ được giữ là chưa xác định.</div>}
            {result && <>
              <div className="rounded-xl border border-cyan-500/25 bg-space-900 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><h3 className="text-lg font-semibold">{best ? 'Phương án đứng đầu trong tập đã khảo sát' : result.status === 'unknown' ? 'Chưa đủ dữ liệu để chọn phương án' : 'Không có phương án đạt các ngưỡng đã chọn'}</h3>
                    {result.reason && <p className="mt-2 text-sm text-amber-200">{result.reason}</p>}
                  </div>
                  <button onClick={exportResult} className="flex items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 text-xs hover:bg-space-800"><Download size={15} />Xuất kết quả JSON</button>
                </div>
                {best && <div className="mt-4 space-y-2">
                  <p className="text-xl font-semibold text-cyan-300">{best.site_id}</p>
                  <p className="text-sm">Bắt đầu: <strong>{formatTime(best.landing_time_utc)}</strong></p>
                  <p className="text-sm">Kết thúc: {formatTime(best.end_time_utc)} · {best.mission_hours} giờ</p>
                  <p className="text-sm text-slate-300">Tọa độ: {best.latitude_deg.toFixed(6)}°, {best.longitude_deg.toFixed(6)}° (Đông dương)</p>
                  <p className="text-sm">Nắng {best.sun_ratio_pct.toFixed(2)}% · Earth LOS {best.earth_ratio_pct.toFixed(2)}% · Đồng thời {best.both_ratio_pct.toFixed(2)}%</p>
                </div>}
                <p className="mt-4 text-xs text-slate-400">Đạt ngưỡng: {result.feasible_count}/{result.requested_count} · Chưa xác định: {result.blocked_count} · {result.result_class}</p>
                {result.step_minutes && <p className="mt-2 text-xs text-slate-400">Kết quả đã tính: {result.mission_hours} giờ nhiệm vụ, mẫu mỗi {result.step_minutes} phút; giờ bắt đầu thử mỗi {result.search_step_minutes} phút. Tối ưu trong tập ứng viên và lưới giờ này; thay biểu mẫu cần tính lại.</p>}
                {result.constraints && <p className="mt-2 text-xs text-slate-400">Ngưỡng của kết quả: nắng ≥{result.constraints.min_sun_ratio_pct}%, LOS ≥{result.constraints.min_earth_ratio_pct}%; tối ≤{result.constraints.max_dark_hours} giờ, mất LOS ≤{result.constraints.max_comm_gap_hours} giờ; dốc ≤{result.constraints.max_slope_deg}°, TRI ≤{result.constraints.max_tri_value} m.</p>}
              </div>
              {result.ranking.length > 0 && <div className="overflow-x-auto rounded-xl border border-slate-700">
                <table className="w-full whitespace-nowrap text-left text-xs"><caption className="p-3 text-left text-slate-400">Tối đa 100 phương án đầu; file JSON giữ đầy đủ kết quả. Hòa điểm xếp theo site ID rồi giờ bắt đầu.</caption>
                  <thead className="bg-space-900 text-slate-300"><tr>{['Vị trí', 'Bắt đầu', 'Nắng %', 'LOS %', 'Tối dài nhất', 'Mất LOS', 'Dốc °', 'TRI m', 'MCDA'].map(label => <th key={label} className="p-3">{label}</th>)}</tr></thead>
                  <tbody>{result.ranking.slice(0, 100).map(row => <tr key={`${row.site_id}-${row.landing_time_utc}`} className="border-t border-slate-800"><td className="p-3 text-cyan-300">{row.site_id}</td><td className="p-3">{formatTime(row.landing_time_utc)}</td><td className="p-3">{row.sun_ratio_pct.toFixed(2)}</td><td className="p-3">{row.earth_ratio_pct.toFixed(2)}</td><td className="p-3">{row.max_dark_hours.toFixed(2)} h</td><td className="p-3">{row.max_comm_gap_hours.toFixed(2)} h</td><td className="p-3">{row.slope_deg.toFixed(2)}</td><td className="p-3">{row.tri_value.toFixed(3)}</td><td className="p-3">{row.mcda_score.toFixed(5)}</td></tr>)}</tbody>
                </table>
              </div>}
              {(result.blocked.length > 0 || result.rejected.length > 0) && <details className="rounded-xl border border-slate-700 p-4 text-sm"><summary className="cursor-pointer">Lý do chưa xác định / không đạt ngưỡng</summary><ul className="mt-3 space-y-2 text-xs text-slate-400">
                {result.blocked.slice(0, 20).map(row => <li key={`b-${row.site_id}-${row.landing_time_utc}`}>{row.site_id} · {formatTime(row.landing_time_utc)}: {row.reason}</li>)}
                {result.rejected.slice(0, 20).map(row => <li key={`r-${row.site_id}-${row.landing_time_utc}`}>{row.site_id} · {formatTime(row.landing_time_utc)}: {row.rejection_reasons.join('; ')}</li>)}
              </ul><p className="mt-2 text-xs text-slate-500">Hiển thị tối đa 20 dòng mỗi nhóm; xem JSON để có đủ.</p></details>}
            </>}
          </section>
        </div>
      </div>
    </div>
  );
};

export const MissionPlannerPage: React.FC = () => {
  const [view, setView] = useState('daylight');
  return <div className="flex h-full flex-col">
    <nav aria-label="Chế độ xem ngày giờ" className="flex shrink-0 gap-3 border-b border-slate-800 bg-space-900 px-5 py-3 text-sm">
      <button onClick={() => setView('daylight')} aria-pressed={view === 'daylight'} className={view === 'daylight' ? 'font-semibold text-amber-300' : 'text-slate-400'}>Ánh sáng trong ngày</button>
      <button onClick={() => setView('mission')} aria-pressed={view === 'mission'} className={view === 'mission' ? 'font-semibold text-cyan-300' : 'text-slate-400'}>Tìm lịch nhiệm vụ nhiều giờ</button>
    </nav>
    <div className="min-h-0 flex-1">{view === 'daylight' ? <DaylightPlannerPage /> : <MissionWindowPlanner />}</div>
  </div>;
};
