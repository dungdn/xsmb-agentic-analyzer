import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api/client';

export function HeuristicsTab() {
  const [asOfDate, setAsOfDate] = useState('2026-12-04');
  const [suggestions, setSuggestions] = useState<any>(null);
  const [sugLoading, setSugLoading] = useState(false);
  const [sugErr, setSugErr] = useState<string | null>(null);

  const [btFrom, setBtFrom] = useState('2020-01-01');
  const [btTo, setBtTo] = useState('2026-12-04');
  const [frameDays, setFrameDays] = useState<string>('');
  const [backtest, setBacktest] = useState<any>(null);
  const [btLoading, setBtLoading] = useState(false);
  const [btErr, setBtErr] = useState<string | null>(null);

  async function loadSuggestions(dateArg?: string) {
    setSugLoading(true);
    setSugErr(null);
    try {
      const res = await api.getHeuristicSuggestions(dateArg || undefined);
      setSuggestions(res);
      if (res.asOfDate) setAsOfDate(res.asOfDate);
    } catch (err) {
      setSugErr(err instanceof Error ? err.message : String(err));
    } finally {
      setSugLoading(false);
    }
  }

  useEffect(() => {
    loadSuggestions();
  }, []);

  async function handleRunBacktest() {
    setBtLoading(true);
    setBtErr(null);
    try {
      const res = await api.runHeuristicBacktest({
        fromDate: btFrom,
        toDate: btTo,
        ...(frameDays ? { frameDays: Number(frameDays) } : {}),
      });
      setBacktest(res);
    } catch (err) {
      setBtErr(err instanceof Error ? err.message : String(err));
    } finally {
      setBtLoading(false);
    }
  }

  return (
    <div>
      <div className="alert alert-warn" style={{ marginTop: 0, marginBottom: 16 }}>
        <strong>Chế độ nghiên cứu Local (ADR-012):</strong> Các bộ số tham khảo dưới đây được sinh xác
        định từ 16 quy tắc dân gian (Lô, Đề 2 số, Đề 3 càng). Luôn đối chiếu với{' '}
        <strong>Bảng Backtest Lịch sử</strong> bên dưới để đánh giá khách quan so với xác suất ngẫu
        nhiên lý thuyết.
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h2>1. Tổng hợp số tham khảo theo ngày quay (Rule Confluence)</h2>
        <div className="form-row">
          <div className="field">
            <label>Tính từ dữ liệu kỳ quay (asOfDate)</label>
            <input type="date" value={asOfDate} onChange={(e) => setAsOfDate(e.target.value)} />
          </div>
          <button className="btn" onClick={() => loadSuggestions(asOfDate)} disabled={sugLoading}>
            {sugLoading ? 'Đang tổng hợp...' : 'Tổng hợp gợi ý tham khảo'}
          </button>
        </div>

        {sugErr && <div className="alert alert-error">{sugErr}</div>}

        {suggestions && (
          <>
            {(() => {
              const bestDe = (suggestions.deSuggestions ?? []).slice(0, 2);
              const bestDe3Cang = (suggestions.de3CangSuggestions ?? []).slice(0, 3);
              const nonGanLo = (suggestions.loSuggestions ?? []).filter((x: any) => !x.isLoGanWarning);
              const bestLo = (nonGanLo.length >= 2 ? nonGanLo : suggestions.loSuggestions ?? []).slice(0, 2);

              return (
                <div
                  className="card"
                  style={{
                    background: 'linear-gradient(135deg, rgba(16,185,129,0.08), rgba(56,189,248,0.08))',
                    borderColor: 'rgba(56, 189, 248, 0.45)',
                    marginBottom: 16,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                      marginBottom: 12,
                    }}
                  >
                    <h3 style={{ margin: 0 }}>
                      Thống kê nhanh — Bộ số tham khảo nổi bật ({suggestions.asOfDate})
                    </h3>
                    <span className="badge badge-warn">
                      Weighted Score (1/√|C| × Rolling Lift + Markov) &amp; lọc lô gan • Chỉ tham khảo
                    </span>
                  </div>

                  <table className="table">
                    <thead>
                      <tr>
                        <th style={{ width: '24%' }}>Hạng mục</th>
                        <th style={{ width: '34%' }}>Bộ số nổi bật</th>
                        <th>Cơ sở đồng thuận</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>
                          <strong>Số Đề đẹp nhất</strong> (1–2 số)
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            {bestDe.map((item: any) => (
                              <span
                                key={item.number}
                                className="mono"
                                style={{
                                  fontSize: '1.15rem',
                                  fontWeight: 700,
                                  padding: '4px 12px',
                                  borderRadius: 8,
                                  background: 'rgba(16, 185, 129, 0.18)',
                                  border: '1px solid rgba(16, 185, 129, 0.5)',
                                  color: '#6ee7b7',
                                }}
                              >
                                {item.number}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td style={{ fontSize: '0.84rem', color: '#cbd5e1' }}>
                          {bestDe
                            .map(
                              (i: any) =>
                                `${i.number} (Score ${i.weightedScore?.toFixed(2) ?? '-'} • ${i.confluenceCount} cầu: ${i.matchedRules.join(', ')})`,
                            )
                            .join(' • ')}
                        </td>
                      </tr>

                      <tr>
                        <td>
                          <strong>Đề 3 Càng đẹp nhất</strong> (2–3 số)
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            {bestDe3Cang.map((item: any) => (
                              <span
                                key={item.number}
                                className="mono"
                                style={{
                                  fontSize: '1.15rem',
                                  fontWeight: 700,
                                  padding: '4px 12px',
                                  borderRadius: 8,
                                  background: 'rgba(245, 158, 11, 0.18)',
                                  border: '1px solid rgba(245, 158, 11, 0.5)',
                                  color: '#fcd34d',
                                }}
                              >
                                {item.number}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td style={{ fontSize: '0.84rem', color: '#cbd5e1' }}>
                          {bestDe3Cang
                            .map(
                              (i: any) =>
                                `${i.number} (Score ${i.weightedScore?.toFixed(2) ?? '-'} • ${i.confluenceCount} cầu ghép càng)`,
                            )
                            .join(' • ')}
                        </td>
                      </tr>

                      <tr>
                        <td>
                          <strong>Số Lô đẹp nhất</strong> (2 số)
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            {bestLo.map((item: any) => (
                              <span
                                key={item.number}
                                className="mono"
                                style={{
                                  fontSize: '1.15rem',
                                  fontWeight: 700,
                                  padding: '4px 12px',
                                  borderRadius: 8,
                                  background: 'rgba(56, 189, 248, 0.18)',
                                  border: '1px solid rgba(56, 189, 248, 0.5)',
                                  color: '#7dd3fc',
                                }}
                              >
                                {item.number}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td style={{ fontSize: '0.84rem', color: '#cbd5e1' }}>
                          {bestLo
                            .map(
                              (i: any) =>
                                `${i.number} (Score ${i.weightedScore?.toFixed(2) ?? '-'} • ${i.confluenceCount} cầu, chưa về ${i.currentGapDraws ?? '?'} kỳ)`,
                            )
                            .join(' • ')}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              );
            })()}

            <div className="grid-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
              <div className="card" style={{ background: '#0d1526' }}>
                <h3>Gợi ý Lô (2 số cuối — 27 giải)</h3>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Số</th>
                      <th>Đồng thuận</th>
                      <th>Kỳ chưa về</th>
                    </tr>
                  </thead>
                  <tbody>
                    {suggestions.loSuggestions.slice(0, 10).map((item: any) => (
                      <tr key={item.number}>
                        <td className="mono" style={{ fontWeight: 700, color: '#38bdf8' }}>
                          {item.number}
                        </td>
                        <td>
                          <span className="badge badge-ok">{item.confluenceCount} cầu</span>
                        </td>
                        <td>
                          {item.currentGapDraws ?? '—'} kỳ{' '}
                          {item.isLoGanWarning && (
                            <span className="badge badge-danger" style={{ marginLeft: 4 }}>
                              Lô gan
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="card" style={{ background: '#0d1526' }}>
                <h3>Gợi ý Đề (2 số cuối Giải ĐB)</h3>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Số Đề</th>
                      <th>Đồng thuận</th>
                      <th>Quy tắc</th>
                    </tr>
                  </thead>
                  <tbody>
                    {suggestions.deSuggestions.slice(0, 10).map((item: any) => (
                      <tr key={item.number}>
                        <td className="mono" style={{ fontWeight: 700, color: '#10b981' }}>
                          {item.number}
                        </td>
                        <td>
                          <span className="badge badge-ok">{item.confluenceCount} cầu</span>
                        </td>
                        <td style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                          {item.matchedRules.join(', ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="card" style={{ background: '#0d1526' }}>
                <h3>Gợi ý Đề 3 Càng (4 phương pháp ghép càng)</h3>
                <p className="subtitle" style={{ marginBottom: 8 }}>
                  Càng đồng thuận cao:{' '}
                  {suggestions.cangDigitConfluence
                    .slice(0, 4)
                    .map((c: any) => `${c.digit} (${c.count} cầu)`)
                    .join(' • ')}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {suggestions.de3CangSuggestions.map((item: any) => (
                    <span
                      key={item.number}
                      className="mono"
                      style={{
                        padding: '5px 10px',
                        borderRadius: 8,
                        background: item.confluenceCount >= 2 ? 'rgba(245, 158, 11, 0.2)' : '#1e293b',
                        border:
                          item.confluenceCount >= 2
                            ? '1px solid rgba(245, 158, 11, 0.5)'
                            : '1px solid #334155',
                        color: item.confluenceCount >= 2 ? '#fcd34d' : '#e2e8f0',
                        fontWeight: 600,
                      }}
                      title={`Đồng thuận ${item.confluenceCount} cầu: ${item.matchedRules.join(', ')}`}
                    >
                      {item.number} ({item.confluenceCount})
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ marginTop: 14 }}>
              <h3>Chi tiết các cầu đã kích hoạt tại ngày {suggestions.asOfDate}</h3>
              <table className="table">
                <thead>
                  <tr>
                    <th>Nhóm</th>
                    <th>Phương pháp</th>
                    <th>Khung</th>
                    <th>Bằng chứng dữ liệu</th>
                  </tr>
                </thead>
                <tbody>
                  {suggestions.activeSignals.map((sig: any) => (
                    <tr key={sig.ruleId}>
                      <td>
                        <span className="badge badge-ok">{sig.category}</span>
                      </td>
                      <td>{sig.ruleName}</td>
                      <td>{sig.frameDays} ngày</td>
                      <td style={{ color: '#cbd5e1' }}>{sig.evidence}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <div className="card">
        <h2>2. Walk-Forward Historical Backtest (So sánh thực tế vs Ngẫu nhiên lý thuyết)</h2>
        <div className="form-row">
          <div className="field">
            <label>Từ ngày</label>
            <input type="date" value={btFrom} onChange={(e) => setBtFrom(e.target.value)} />
          </div>
          <div className="field">
            <label>Đến ngày</label>
            <input type="date" value={btTo} onChange={(e) => setBtTo(e.target.value)} />
          </div>
          <div className="field">
            <label>Khung ngày (tùy chọn)</label>
            <select value={frameDays} onChange={(e) => setFrameDays(e.target.value)}>
              <option value="">Mặc định từng phương pháp</option>
              <option value="1">Khung 1 ngày</option>
              <option value="2">Khung 2 ngày</option>
              <option value="3">Khung 3 ngày</option>
            </select>
          </div>
          <button className="btn" onClick={handleRunBacktest} disabled={btLoading}>
            {btLoading ? 'Đang chạy Backtest...' : 'Chạy Backtest 16 phương pháp'}
          </button>
        </div>

        {btErr && <div className="alert alert-error">{btErr}</div>}

        {backtest && (
          <div>
            <p className="subtitle" style={{ marginBottom: 14 }}>
              {backtest.summary} • <code>analysisRunId: {backtest.analysisRunId}</code>
            </p>

            <div style={{ width: '100%', height: 320, marginBottom: 18 }}>
              <ResponsiveContainer>
                <BarChart
                  data={backtest.metrics.map((m: any) => ({
                    ruleId: m.ruleId.replace('lo_', 'L:').replace('de_3cang_', '3C:').replace('de_', 'D:'),
                    empiricalPct: Number((m.empiricalHitRate * 100).toFixed(2)),
                    baselinePct: Number((m.theoreticalBaselineRate * 100).toFixed(2)),
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#273549" />
                  <XAxis dataKey="ruleId" stroke="#94a3b8" fontSize={10} angle={-25} textAnchor="end" height={70} />
                  <YAxis stroke="#94a3b8" fontSize={12} unit="%" />
                  <Tooltip
                    contentStyle={{ background: '#111827', border: '1px solid #334155', borderRadius: 8 }}
                  />
                  <Legend />
                  <Bar dataKey="empiricalPct" name="Tỷ lệ trúng thực tế (%)" fill="#38bdf8" />
                  <Bar dataKey="baselinePct" name="Ngẫu nhiên lý thuyết (%)" fill="#f59e0b" />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <table className="table">
              <thead>
                <tr>
                  <th>Nhóm</th>
                  <th>Phương pháp</th>
                  <th>Khung</th>
                  <th>Số lần kích hoạt</th>
                  <th>Số ứng viên TB</th>
                  <th>Thực tế (%)</th>
                  <th>Lý thuyết (%)</th>
                  <th>Chênh lệch</th>
                  <th>p-value</th>
                </tr>
              </thead>
              <tbody>
                {backtest.metrics.map((m: any) => (
                  <tr key={m.ruleId}>
                    <td>
                      <span className="badge badge-ok">{m.category}</span>
                    </td>
                    <td>{m.ruleName}</td>
                    <td>{m.frameDays}N</td>
                    <td>{m.triggers}</td>
                    <td>{m.avgCandidatesPerTrigger.toFixed(1)}</td>
                    <td className="mono">{(m.empiricalHitRate * 100).toFixed(2)}%</td>
                    <td className="mono">{(m.theoreticalBaselineRate * 100).toFixed(2)}%</td>
                    <td
                      className="mono"
                      style={{ color: m.diffVsBaseline >= 0 ? '#6ee7b7' : '#fda4af' }}
                    >
                      {m.diffVsBaseline >= 0 ? '+' : ''}
                      {(m.diffVsBaseline * 100).toFixed(2)}%
                    </td>
                    <td className="mono">{m.pValue.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
