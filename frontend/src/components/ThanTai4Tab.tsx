import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api/client';

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const dt = new Date(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

type WindowPreset = 'all' | '30' | '60' | '90' | '180' | 'custom';

export function ThanTai4Tab() {
  const [summary, setSummary] = useState<any>(null);
  const [analytics, setAnalytics] = useState<any>(null);
  const [suggestions, setSuggestions] = useState<any>(null);
  const [backtest, setBacktest] = useState<any>(null);
  const [syncing, setSyncing] = useState(false);
  const [btLoading, setBtLoading] = useState(false);
  const [bfFrom, setBfFrom] = useState('2026-05-01');
  const [bfTo, setBfTo] = useState('2026-05-23');
  const [bfLoading, setBfLoading] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [windowPreset, setWindowPreset] = useState<WindowPreset>('all');
  const [sugLoading, setSugLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function handleLoadSuggestionsByRange(startArg?: string, endArg?: string) {
    setSugLoading(true);
    setErr(null);
    try {
      const sug = await api.getTt4Suggestions({
        startDate: startArg || undefined,
        endDate: endArg || undefined,
      });
      setSuggestions(sug);
      if (sug.startDate) setStartDate(sug.startDate);
      if (sug.endDate) setEndDate(sug.endDate);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setSugLoading(false);
    }
  }

  function applyWindowPreset(preset: Exclude<WindowPreset, 'custom'>) {
    setWindowPreset(preset);
    if (preset === 'all') {
      const earliest = summary?.earliestDrawDate || '';
      setStartDate(earliest);
      handleLoadSuggestionsByRange(undefined, endDate || undefined);
    } else {
      const baseEnd = endDate || summary?.latestDrawDate || '';
      const nextStart = baseEnd ? shiftIsoDate(baseEnd, -(Number(preset) - 1)) : '';
      setStartDate(nextStart);
      handleLoadSuggestionsByRange(nextStart || undefined, baseEnd || undefined);
    }
  }

  function handleEndDateChange(nextEnd: string) {
    setEndDate(nextEnd);
    if (windowPreset !== 'custom' && windowPreset !== 'all' && nextEnd) {
      setStartDate(shiftIsoDate(nextEnd, -(Number(windowPreset) - 1)));
    }
  }

  async function loadAll() {
    setErr(null);
    try {
      const sum = await api.getTt4Summary();
      setSummary(sum);
      if (sum.totalDraws > 0) {
        const [ana, sug] = await Promise.all([api.getTt4Analytics(), api.getTt4Suggestions()]);
        setAnalytics(ana);
        setSuggestions(sug);
        if (sug.startDate) setStartDate(sug.startDate);
        if (sug.endDate) setEndDate(sug.endDate);
        setWindowPreset('all');
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleSync(days: 30 | 90 | 200) {
    setSyncing(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await api.syncTt4(days);
      setMsg(
        `Đã đồng bộ Thần Tài 4 (${days} ngày): quét ${res.recordsSeen} kỳ, thêm mới ${res.recordsCreated} kỳ.`,
      );
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setSyncing(false);
    }
  }

  async function handleBackfill() {
    setBfLoading(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await api.backfillTt4({ fromDate: bfFrom, toDate: bfTo, delayMs: 250 });
      setMsg(
        `Backfill Thần Tài 4 (${res.fromDate} → ${res.toDate}): đã có ${res.alreadyExisted} kỳ, quét thiếu ${res.attemptedFetch} ngày → thêm mới ${res.recordsCreated} kỳ.`,
      );
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBfLoading(false);
    }
  }

  async function handleBacktest() {
    setBtLoading(true);
    setErr(null);
    try {
      const res = await api.runTt4Backtest();
      setBacktest(res);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBtLoading(false);
    }
  }

  return (
    <div>
      <div className="alert alert-warn" style={{ marginTop: 0, marginBottom: 16 }}>
        <strong>Kỳ vọng hoàn trả cố định ≈ 50.00%:</strong> bảng giải có hệ số cố định nên mọi cách chọn số đều
        có cùng kỳ vọng; &quot;điểm&quot; chỉ là xếp hạng mô tả, không phải xác suất. Kết quả backtest nằm trong dải
        95% của vé ngẫu nhiên nghĩa là không phân biệt được với may rủi.
      </div>
      <div className="card" style={{ marginBottom: 16 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <h2 style={{ margin: '0 0 4px' }}>Xổ số Điện toán Thần Tài 4 (0000–9999)</h2>
            <p className="subtitle" style={{ margin: 0 }}>
              Phân rã 4 vị trí chữ số • 2 số đầu &amp; 2 số cuối • Walk-Forward Backtest 5 hạng giải
              thưởng (1.220× / 110× / 10× — EV lý thuyết 50.00%)
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-secondary" onClick={() => handleSync(30)} disabled={syncing || bfLoading}>
              Sync 30 kỳ
            </button>
            <button className="btn" onClick={() => handleSync(200)} disabled={syncing || bfLoading}>
              {syncing ? 'Đang đồng bộ...' : 'Đồng bộ 200 kỳ (xskt.com.vn)'}
            </button>
          </div>
        </div>

        <div
          className="form-row"
          style={{
            marginTop: 14,
            paddingTop: 12,
            borderTop: '1px solid var(--border)',
            marginBottom: 0,
          }}
        >
          <div className="field">
            <label>Backfill từ ngày</label>
            <input type="date" value={bfFrom} onChange={(e) => setBfFrom(e.target.value)} />
          </div>
          <div className="field">
            <label>Đến ngày (tối đa 120 ngày thiếu/lần)</label>
            <input type="date" value={bfTo} onChange={(e) => setBfTo(e.target.value)} />
          </div>
          <button className="btn btn-secondary" onClick={handleBackfill} disabled={bfLoading || syncing}>
            {bfLoading ? 'Đang Backfill...' : 'Backfill dữ liệu thiếu'}
          </button>
        </div>

        {msg && (
          <div
            className="alert"
            style={{
              background: 'rgba(16, 185, 129, 0.12)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              color: '#6ee7b7',
            }}
          >
            {msg}
          </div>
        )}
        {err && <div className="alert alert-error">{err}</div>}
      </div>

      {summary && (
        <div className="grid-4">
          <div className="card">
            <div className="metric-label">Tổng số kỳ Thần Tài 4</div>
            <div className="metric-value">{summary.totalDraws}</div>
          </div>
          <div className="card">
            <div className="metric-label">Ngày sớm nhất</div>
            <div className="metric-value mono">{summary.earliestDrawDate ?? '—'}</div>
          </div>
          <div className="card">
            <div className="metric-label">Ngày mới nhất</div>
            <div className="metric-value mono">{summary.latestDrawDate ?? '—'}</div>
          </div>
          <div className="card">
            <div className="metric-label">Kỳ gần nhất</div>
            <div className="metric-value mono" style={{ color: '#fcd34d' }}>
              {summary.recentDraws?.[0]?.fullCode ?? '—'}
            </div>
          </div>
        </div>
      )}

      {suggestions && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h2>1. Gợi ý bộ số tham khảo Thần Tài 4 theo khoảng ngày (Multi-Signal Ensemble)</h2>
          <div className="form-row" style={{ marginBottom: 8 }}>
            <div className="field">
              <label>Từ ngày (start_date)</label>
              <input
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setWindowPreset('custom');
                }}
              />
            </div>
            <div className="field">
              <label>Đến ngày (end_date)</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => handleEndDateChange(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Cửa sổ dữ liệu nhanh</label>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {(
                  [
                    { id: 'all', label: 'Toàn bộ (Mặc định)' },
                    { id: '30', label: '30 ngày' },
                    { id: '60', label: '60 ngày' },
                    { id: '90', label: '90 ngày' },
                    { id: '180', label: '180 ngày' },
                  ] as Array<{ id: Exclude<WindowPreset, 'custom'>; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="btn"
                    style={{
                      padding: '6px 10px',
                      fontSize: '0.82rem',
                      background:
                        windowPreset === opt.id ? 'rgba(245, 158, 11, 0.25)' : 'rgba(30, 41, 59, 0.7)',
                      border:
                        windowPreset === opt.id
                          ? '1px solid #f59e0b'
                          : '1px solid rgba(148, 163, 184, 0.35)',
                      color: windowPreset === opt.id ? '#fcd34d' : '#cbd5e1',
                    }}
                    onClick={() => applyWindowPreset(opt.id)}
                    disabled={sugLoading}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="form-row">
            <button
              className="btn"
              onClick={() =>
                handleLoadSuggestionsByRange(
                  windowPreset === 'all' ? undefined : startDate,
                  endDate,
                )
              }
              disabled={sugLoading}
            >
              {sugLoading ? 'Đang tính...' : 'Xem gợi ý theo khoảng ngày'}
            </button>
            <span className="badge badge-warn" style={{ padding: '7px 12px' }}>
              Cửa sổ: {suggestions.startDate} → {suggestions.endDate} ({suggestions.windowDrawsCount} kỳ)
            </span>
            {suggestions.nextActualDraw && (
              <span className="badge badge-ok" style={{ padding: '7px 12px' }}>
                Kết quả kỳ kế tiếp ({suggestions.nextActualDraw.drawDate}):{' '}
                <strong className="mono">{suggestions.nextActualDraw.fullCode}</strong>
              </span>
            )}
          </div>
          {suggestions.smallSampleWarning && (
            <div className="alert alert-warn" style={{ marginTop: 8, marginBottom: 12 }}>
              {suggestions.smallSampleWarning}
            </div>
          )}
          <div
            className="card"
            style={{
              background: 'linear-gradient(135deg, rgba(245,158,11,0.08), rgba(56,189,248,0.08))',
              borderColor: 'rgba(245, 158, 11, 0.45)',
              marginBottom: 14,
            }}
          >
            <h3 style={{ margin: '0 0 10px' }}>Top 5 Bộ 4 chữ số nổi bật (Positional Markov)</h3>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              {suggestions.recommendedNumbers.map((item: any, idx: number) => (
                <div
                  key={item.fullCode}
                  className="mono"
                  style={{
                    padding: '10px 16px',
                    borderRadius: 10,
                    background: '#0d1526',
                    border: '1px solid rgba(245, 158, 11, 0.5)',
                  }}
                >
                  <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Top #{idx + 1}</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 700, color: '#fcd34d' }}>
                    {item.fullCode}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#cbd5e1' }}>
                    Tổng {item.digitSum} • Score {item.score.toFixed(2)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid-2">
            <div className="card" style={{ background: '#0d1526' }}>
              <h3>Top 2 số đầu (Giải Tư — 10×)</h3>
              <table className="table">
                <thead>
                  <tr>
                    <th>2 số đầu</th>
                    <th>Score</th>
                  </tr>
                </thead>
                <tbody>
                  {suggestions.first2Top.map((x: any) => (
                    <tr key={x.value}>
                      <td className="mono" style={{ fontWeight: 700, color: '#38bdf8' }}>
                        {x.value}xx
                      </td>
                      <td className="mono">{x.score.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card" style={{ background: '#0d1526' }}>
              <h3>Top 2 số cuối (Giải Năm — 10×)</h3>
              <table className="table">
                <thead>
                  <tr>
                    <th>2 số cuối</th>
                    <th>Score</th>
                  </tr>
                </thead>
                <tbody>
                  {suggestions.last2Top.map((x: any) => (
                    <tr key={x.value}>
                      <td className="mono" style={{ fontWeight: 700, color: '#10b981' }}>
                        xx{x.value}
                      </td>
                      <td className="mono">{x.score.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="alert alert-warn">{suggestions.disclaimer}</div>
        </div>
      )}

      {analytics && (
        <div className="grid-2">
          <div className="card">
            <h3>2. Phân phối Tổng 4 chữ số (0–36)</h3>
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <BarChart data={analytics.sumDistribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#273549" />
                  <XAxis dataKey="sum" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{ background: '#111827', border: '1px solid #334155', borderRadius: 8 }}
                  />
                  <Bar dataKey="count" fill="#f59e0b" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 12,
              }}
            >
              <h3 style={{ margin: 0 }}>3. Walk-Forward Backtest &amp; EV (5 hạng giải)</h3>
              <button className="btn" onClick={handleBacktest} disabled={btLoading}>
                {btLoading ? 'Đang chạy...' : 'Chạy Backtest Thần Tài 4'}
              </button>
            </div>

            {backtest && (
              <table className="table">
                <tbody>
                  <tr>
                    <th>Số kỳ đánh giá (Out-of-Sample)</th>
                    <td>{backtest.evaluatedDraws} kỳ</td>
                  </tr>
                  <tr>
                    <th>Trúng ít nhất 1 trong 5 giải (vs lý thuyết 1.99%)</th>
                    <td>
                      {backtest.winningTicketsCount} vé (
                      {(backtest.any2OrBetterHitRate * 100).toFixed(2)}% • p ={' '}
                      {backtest.any2OrBetterPValue})
                    </td>
                  </tr>
                  <tr>
                    <th>Chi tiết: 4 số / 3 đầu / 3 cuối / 2 đầu / 2 cuối</th>
                    <td className="mono">
                      {backtest.exact4Hits} / {backtest.first3Hits} / {backtest.last3Hits} /{' '}
                      {backtest.first2Hits} / {backtest.last2Hits}
                    </td>
                  </tr>
                  <tr>
                    <th>Hoàn trả thực tế vs Kỳ vọng lý thuyết (50.00%)</th>
                    <td className="mono">
                      <strong>{(backtest.empiricalReturnMultiple * 100).toFixed(2)}%</strong> vs{' '}
                      {(backtest.theoreticalReturnMultiple * 100).toFixed(2)}%
                      {backtest.roiNullBand95 && (
                        <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                          Dải 95% của vé ngẫu nhiên: [{(backtest.roiNullBand95.lower * 100).toFixed(1)}%,{' '}
                          {(backtest.roiNullBand95.upper * 100).toFixed(1)}%] —{' '}
                          {backtest.roiWithinNullBand
                            ? 'không phân biệt được với may rủi'
                            : 'nằm ngoài dải (cần kiểm chứng thêm, có thể do may rủi/đuôi nặng)'}
                        </div>
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {summary?.recentDraws?.length > 0 && (
        <div className="card">
          <h3>Lịch sử 15 kỳ Thần Tài 4 gần nhất</h3>
          <table className="table">
            <thead>
              <tr>
                <th>Ngày quay</th>
                <th>Kết quả 4 chữ số</th>
                <th>2 số đầu</th>
                <th>2 số cuối</th>
              </tr>
            </thead>
            <tbody>
              {summary.recentDraws.map((d: any) => (
                <tr key={d.drawDate}>
                  <td className="mono">{d.drawDate}</td>
                  <td className="mono" style={{ fontWeight: 700, color: '#fcd34d' }}>
                    {d.fullCode}
                  </td>
                  <td className="mono">{d.fullCode.slice(0, 2)}</td>
                  <td className="mono">{d.fullCode.slice(2, 4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
