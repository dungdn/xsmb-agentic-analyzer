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

export function DienToan123Tab() {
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
      const sug = await api.getDt123Suggestions({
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

  async function handleBackfill() {
    setBfLoading(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await api.backfillDt123({ fromDate: bfFrom, toDate: bfTo, delayMs: 250 });
      setMsg(
        `Backfill (${res.fromDate} → ${res.toDate}) hoàn tất: đã có sẵn ${res.alreadyExisted} kỳ, quét thiếu ${res.attemptedFetch} ngày → thêm mới ${res.recordsCreated} kỳ (không có/nghỉ lễ: ${res.notFoundOrHolidayDates.length}).`,
      );
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBfLoading(false);
    }
  }

  async function loadAll() {
    setErr(null);
    try {
      const sum = await api.getDt123Summary();
      setSummary(sum);
      if (sum.totalDraws > 0) {
        const [ana, sug] = await Promise.all([api.getDt123Analytics(), api.getDt123Suggestions()]);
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
      const res = await api.syncDt123(days);
      setMsg(
        `Đã đồng bộ Điện toán 1-2-3 (${days} ngày): quét ${res.recordsSeen} kỳ, thêm mới ${res.recordsCreated} kỳ.`,
      );
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setSyncing(false);
    }
  }

  async function handleBacktest() {
    setBtLoading(true);
    setErr(null);
    try {
      const res = await api.runDt123Backtest();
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
        <strong>Kỳ vọng hoàn trả cố định ≈ 47.64%:</strong> bảng giải có hệ số cố định nên mọi cách chọn số đều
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
            <h2 style={{ margin: '0 0 4px' }}>Xổ số Điện toán 1-2-3 (XSKT Miền Bắc)</h2>
            <p className="subtitle" style={{ margin: 0 }}>
              Bộ 1 (0–9) • Bộ 2 (00–99) • Bộ 3 (000–999) — Phân tích phân rã vị trí chữ số, Markov
              bậc 1 &amp; Backtest 7 hạng giải thưởng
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
            <div className="metric-label">Tổng số kỳ Điện toán 1-2-3</div>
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
            <div className="metric-value mono" style={{ color: '#38bdf8' }}>
              {summary.recentDraws?.[0]?.fullCode ?? '—'}
            </div>
          </div>
        </div>
      )}

      {suggestions && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h2>1. Gợi ý bộ số tham khảo Điện toán 1-2-3 theo khoảng ngày (Multi-Signal Ensemble)</h2>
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
                        windowPreset === opt.id ? 'rgba(56, 189, 248, 0.25)' : 'rgba(30, 41, 59, 0.7)',
                      border:
                        windowPreset === opt.id
                          ? '1px solid #38bdf8'
                          : '1px solid rgba(148, 163, 184, 0.35)',
                      color: windowPreset === opt.id ? '#7dd3fc' : '#cbd5e1',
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
              background: 'linear-gradient(135deg, rgba(16,185,129,0.08), rgba(56,189,248,0.08))',
              borderColor: 'rgba(56, 189, 248, 0.45)',
              marginBottom: 14,
            }}
          >
            <h3 style={{ margin: '0 0 10px' }}>Top 3 Bộ vé 1-2-3 tham khảo nổi bật</h3>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              {suggestions.recommendedTickets.map((t: any, idx: number) => (
                <div
                  key={t.fullCode}
                  className="mono"
                  style={{
                    padding: '10px 18px',
                    borderRadius: 10,
                    background: '#0d1526',
                    border: '1px solid rgba(56, 189, 248, 0.5)',
                  }}
                >
                  <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Bộ #{idx + 1}</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 700, color: '#7dd3fc' }}>
                    {t.fullCode}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#6ee7b7' }}>
                    Score: {t.combinedScore}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
            <div className="card" style={{ background: '#0d1526' }}>
              <h3>Top Bộ 1 (0–9)</h3>
              <table className="table">
                <thead>
                  <tr>
                    <th>Số</th>
                    <th>Markov P</th>
                    <th>Chưa về</th>
                  </tr>
                </thead>
                <tbody>
                  {suggestions.part1Top.map((x: any) => (
                    <tr key={x.value}>
                      <td className="mono" style={{ fontWeight: 700, color: '#38bdf8' }}>
                        {x.value}
                      </td>
                      <td className="mono">{(x.markovProb * 100).toFixed(1)}%</td>
                      <td>{x.currentGap} kỳ</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card" style={{ background: '#0d1526' }}>
              <h3>Top Bộ 2 (00–99)</h3>
              <table className="table">
                <thead>
                  <tr>
                    <th>Bộ 2</th>
                    <th>Score</th>
                    <th>Cơ sở phân rã</th>
                  </tr>
                </thead>
                <tbody>
                  {suggestions.part2Top.map((x: any) => (
                    <tr key={x.value}>
                      <td className="mono" style={{ fontWeight: 700, color: '#10b981' }}>
                        {x.value}
                      </td>
                      <td className="mono">{x.score.toFixed(2)}</td>
                      <td style={{ fontSize: '0.76rem', color: '#94a3b8' }}>{x.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card" style={{ background: '#0d1526' }}>
              <h3>Top Bộ 3 (000–999)</h3>
              <table className="table">
                <thead>
                  <tr>
                    <th>Bộ 3</th>
                    <th>Tổng</th>
                    <th>Score</th>
                  </tr>
                </thead>
                <tbody>
                  {suggestions.part3Top.map((x: any) => (
                    <tr key={x.value}>
                      <td className="mono" style={{ fontWeight: 700, color: '#fcd34d' }}>
                        {x.value}
                      </td>
                      <td>{x.digitSum}</td>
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
            <h3>2. Phân phối Tổng 3 chữ số của Bộ 3 (0–27)</h3>
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <BarChart data={analytics.part3SumDistribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#273549" />
                  <XAxis dataKey="sum" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{ background: '#111827', border: '1px solid #334155', borderRadius: 8 }}
                  />
                  <Bar dataKey="count" fill="#38bdf8" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="subtitle" style={{ marginTop: 10 }}>
              <strong>Kiểm định độc lập chéo:</strong> Bộ 1 ↔ Bộ 2 (p ={' '}
              <code>{analytics.crossPartIndependence.p1VsP2PValue}</code>), Bộ 2 ↔ Bộ 3 (p ={' '}
              <code>{analytics.crossPartIndependence.p2VsP3PValue}</code>) —{' '}
              {analytics.crossPartIndependence.interpretation}
            </p>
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
              <h3 style={{ margin: 0 }}>3. Walk-Forward Backtest &amp; Kỳ vọng hoàn trả (EV)</h3>
              <button className="btn" onClick={handleBacktest} disabled={btLoading}>
                {btLoading ? 'Đang chạy...' : 'Chạy Backtest 1-2-3'}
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
                    <th>Trúng Bộ 1 (vs lý thuyết 10%)</th>
                    <td>
                      {backtest.part1Hits} ({(backtest.part1HitRate * 100).toFixed(2)}% • p ={' '}
                      {backtest.part1PValue})
                    </td>
                  </tr>
                  <tr>
                    <th>Trúng Bộ 2 (vs 1%) / Bộ 3 (vs 0.1%)</th>
                    <td>
                      {backtest.part2Hits} ({(backtest.part2HitRate * 100).toFixed(2)}%) /{' '}
                      {backtest.part3Hits} ({(backtest.part3HitRate * 100).toFixed(2)}%)
                    </td>
                  </tr>
                  <tr>
                    <th>Số vé có giải (≥ Giải Bảy 1×)</th>
                    <td>{backtest.winningTicketsCount} vé</td>
                  </tr>
                  <tr>
                    <th>Hoàn trả thực tế vs Kỳ vọng lý thuyết (47.64%)</th>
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
          <h3>Lịch sử 15 kỳ Điện toán 1-2-3 gần nhất</h3>
          <table className="table">
            <thead>
              <tr>
                <th>Ngày quay</th>
                <th>Bộ 1</th>
                <th>Bộ 2</th>
                <th>Bộ 3</th>
                <th>Mã đầy đủ</th>
              </tr>
            </thead>
            <tbody>
              {summary.recentDraws.map((d: any) => (
                <tr key={d.drawDate}>
                  <td className="mono">{d.drawDate}</td>
                  <td className="mono">{d.part1}</td>
                  <td className="mono">{d.part2}</td>
                  <td className="mono">{d.part3}</td>
                  <td className="mono" style={{ fontWeight: 700, color: '#38bdf8' }}>
                    {d.fullCode}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
