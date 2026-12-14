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

const RULE_LABELS: Record<string, string> = {
  lo_roi_tu_de: 'Lô rơi từ Đề',
  lo_roi_tu_lo: 'Lô rơi trùng vị trí',
  lo_qua_tram: 'Lô Quả Trám',
  lo_kep_g4_g5: 'Lô Kẹp G4/G5',
  lo_g7_dau_duoi: 'Giải 7 đầu–đuôi',
  lo_tam_giac: 'Hình Tam Giác',
  lo_bac_nho_cap: 'Bạc Nhớ cặp',
  lo_bac_nho_dau_cam: 'Bạc Nhớ đầu câm',
  lo_gdb_kep_ghep: 'Ghép Lô GĐB về Kép',
  lo_gdb_kep_roi_bong: 'Lô rơi Kép & Bóng Âm/Dương',
  lo_pascal_db_g1: 'Pascal GĐB+G1 (Lô)',
  lo_pascal_g1_db: 'Pascal G1+GĐB (Lô)',
  de_pascal_db_g1: 'Pascal GĐB+G1 (Đề)',
  de_3cang_pascal: 'Càng Pascal (hàng 3 số)',
  lo_markov_dynamic: 'Bạc Nhớ Động Markov',
  de_cham_thu4: 'Chạm Đề Thứ 4',
  de_tong_thu2: 'Tổng Đề Thứ 2',
  de_cham_cn_sum: 'Chạm tổng GĐB CN',
  de_kep_bang: 'Cầu Đề Kẹp (Kép)',
  de_gdb_kep_cham_ke: 'Chạm số kề trước Kép GĐB',
  de_gdb_kep_cham_bong: 'Chạm Kép & Bóng Dương',
  de_markov_dynamic: 'Markov Đề bậc 1',
  de_3cang_ghep_thu: 'Càng theo Thứ',
  de_3cang_ghep_tong_de: 'Càng Tổng Đề + Bóng',
  de_3cang_ghep_gdb_g1: 'Càng GĐB + G1',
  de_3cang_ghep_g7: 'Càng G7.1 + G7.4',
};

function formatRuleNames(ruleIds: string[]): string {
  return ruleIds.map((id) => RULE_LABELS[id] ?? id).join(', ');
}

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const dt = new Date(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

type RangePreset = '1' | '7' | '14' | '21' | '30' | 'custom';

export function HeuristicsTab() {
  const [startDate, setStartDate] = useState('2026-12-09');
  const [endDate, setEndDate] = useState('2026-12-09');
  const [rangePreset, setRangePreset] = useState<RangePreset>('1');
  const [excludeWeakRules, setExcludeWeakRules] = useState(false);
  const [suggestions, setSuggestions] = useState<any>(null);
  const [sugLoading, setSugLoading] = useState(false);
  const [sugErr, setSugErr] = useState<string | null>(null);

  const [btFrom, setBtFrom] = useState('2020-01-01');
  const [btTo, setBtTo] = useState('2026-12-09');
  const [frameDays, setFrameDays] = useState<string>('');
  const [backtest, setBacktest] = useState<any>(null);
  const [btLoading, setBtLoading] = useState(false);
  const [btErr, setBtErr] = useState<string | null>(null);

  const [ensDraws, setEnsDraws] = useState<number>(200);
  const [ensExcludeWeak, setEnsExcludeWeak] = useState<boolean>(false);
  const [ensResult, setEnsResult] = useState<any>(null);
  const [ensLoading, setEnsLoading] = useState(false);
  const [ensErr, setEnsErr] = useState<string | null>(null);

  const [journal, setJournal] = useState<any>(null);
  const [journalBusy, setJournalBusy] = useState(false);
  const [journalMsg, setJournalMsg] = useState<string | null>(null);

  function loadJournal() {
    api
      .listJournal()
      .then(setJournal)
      .catch(() => {});
  }

  async function handleSaveSnapshot() {
    setJournalBusy(true);
    setJournalMsg(null);
    try {
      const saved = await api.createJournalSnapshot({
        startDate,
        endDate,
        excludeWeakRules,
      });
      setJournalMsg(
        saved.status === 'evaluated'
          ? `Đã lưu & tự động đối soát snapshot ngày ${saved.asOfDate} với kỳ ${saved.evaluatedDrawDate}!`
          : `Đã lưu snapshot ngày ${saved.asOfDate} (Top 2 Đề, Top 2 Ba càng, Top 3 Lô) — đang chờ kỳ quay tiếp theo.`,
      );
      loadJournal();
    } catch (err) {
      setJournalMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setJournalBusy(false);
    }
  }

  async function handleReconcileJournal() {
    setJournalBusy(true);
    setJournalMsg(null);
    try {
      const res = await api.reconcileJournal();
      setJournalMsg(
        `Đã kiểm tra ${res.checkedPending} bản ghi đang chờ → chấm điểm mới ${res.newlyEvaluated} bản ghi.`,
      );
      loadJournal();
    } catch (err) {
      setJournalMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setJournalBusy(false);
    }
  }

  async function loadSuggestions(
    startArg?: string,
    endArg?: string,
    excludeArg = excludeWeakRules,
  ) {
    setSugLoading(true);
    setSugErr(null);
    try {
      const res = await api.getHeuristicSuggestions({
        startDate: startArg || undefined,
        endDate: endArg || undefined,
        excludeWeakRules: excludeArg,
      });
      setSuggestions(res);
      if (res.startDate) setStartDate(res.startDate);
      if (res.endDate) setEndDate(res.endDate);
      else if (res.asOfDate) {
        setStartDate(res.asOfDate);
        setEndDate(res.asOfDate);
      }
    } catch (err) {
      setSugErr(err instanceof Error ? err.message : String(err));
    } finally {
      setSugLoading(false);
    }
  }

  function applyRangePreset(preset: Exclude<RangePreset, 'custom'>) {
    const days = Number(preset);
    const nextStart = shiftIsoDate(endDate, -(days - 1));
    setRangePreset(preset);
    setStartDate(nextStart);
    loadSuggestions(nextStart, endDate, excludeWeakRules);
  }

  function handleEndDateChange(nextEnd: string) {
    setEndDate(nextEnd);
    if (rangePreset !== 'custom') {
      const days = Number(rangePreset);
      setStartDate(shiftIsoDate(nextEnd, -(days - 1)));
    }
  }

  useEffect(() => {
    loadSuggestions(undefined, undefined, false);
    loadJournal();
  }, []);

  async function handleRunEnsembleBacktest() {
    setEnsLoading(true);
    setEnsErr(null);
    try {
      const res = await api.runEnsembleBacktest({
        toDate: endDate || undefined,
        evalDraws: ensDraws,
        excludeWeakRules: ensExcludeWeak,
      });
      setEnsResult(res);
    } catch (err) {
      setEnsErr(err instanceof Error ? err.message : String(err));
    } finally {
      setEnsLoading(false);
    }
  }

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
        định từ 25 quy tắc (Lô, Đề 2 số, Đề 3 càng, GĐB về Kép &amp; Factorized Markov). Luôn đối chiếu với{' '}
        <strong>Bảng Backtest Lịch sử</strong> bên dưới để đánh giá khách quan so với xác suất ngẫu
        nhiên lý thuyết.
        <br />
        <strong>Lưu ý thống kê:</strong> &quot;Điểm xếp hạng&quot; không phải xác suất. Trên 21 năm dữ liệu chưa có quy tắc
        nào vượt ngẫu nhiên sau hiệu chỉnh đa kiểm định (FDR); mọi số có xác suất như nhau nếu các kỳ quay độc lập.
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h2>1. Tổng hợp số tham khảo theo ngày quay (Rule Confluence)</h2>
        <div className="form-row" style={{ marginBottom: 8 }}>
          <div className="field">
            <label>Từ ngày (start_date)</label>
            <input
              type="date"
              value={startDate}
              max={endDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setRangePreset('custom');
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
            <label>Chọn nhanh khoảng ngày</label>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(
                [
                  { id: '1', label: '1 ngày (Mặc định)' },
                  { id: '7', label: '7 ngày' },
                  { id: '14', label: '14 ngày' },
                  { id: '21', label: '21 ngày' },
                  { id: '30', label: '30 ngày' },
                ] as Array<{ id: Exclude<RangePreset, 'custom'>; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className="btn"
                  style={{
                    padding: '6px 10px',
                    fontSize: '0.82rem',
                    background:
                      rangePreset === opt.id ? 'rgba(56, 189, 248, 0.25)' : 'rgba(30, 41, 59, 0.7)',
                    border:
                      rangePreset === opt.id
                        ? '1px solid #38bdf8'
                        : '1px solid rgba(148, 163, 184, 0.35)',
                    color: rangePreset === opt.id ? '#7dd3fc' : '#cbd5e1',
                  }}
                  onClick={() => applyRangePreset(opt.id)}
                  disabled={sugLoading}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="form-row">
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: '0.86rem',
              color: '#cbd5e1',
              cursor: 'pointer',
              paddingBottom: 6,
            }}
          >
            <input
              type="checkbox"
              checked={excludeWeakRules}
              onChange={(e) => {
                const next = e.target.checked;
                setExcludeWeakRules(next);
                loadSuggestions(startDate, endDate, next);
              }}
            />
            Tự động lọc cầu đang âm (Z &lt; -1.0)
          </label>
          <button
            className="btn"
            onClick={() => loadSuggestions(startDate, endDate, excludeWeakRules)}
            disabled={sugLoading}
          >
            {sugLoading ? 'Đang tổng hợp...' : 'Tổng hợp gợi ý tham khảo'}
          </button>
        </div>

        {sugErr && <div className="alert alert-error">{sugErr}</div>}

        {suggestions && (
          <>
            {(() => {
              const bestDe = (suggestions.deSuggestions ?? []).slice(0, 2);
              const bestDe3Cang = (suggestions.de3CangSuggestions ?? []).slice(0, 2);
              const nonGanLo = (suggestions.loSuggestions ?? []).filter((x: any) => !x.isLoGanWarning);
              const bestLo = (nonGanLo.length >= 3 ? nonGanLo : suggestions.loSuggestions ?? []).slice(0, 3);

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
                      Thống kê nhanh — Bộ số tham khảo nổi bật (
                      {suggestions.aggregationMode === 'MULTI_DAY_DECAY'
                        ? `${suggestions.startDate} → ${suggestions.endDate} • ${suggestions.windowDrawsCount} kỳ`
                        : `${suggestions.endDate ?? suggestions.asOfDate} • 1 kỳ`}
                      )
                    </h3>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      {suggestions.nextStation && (
                        <span className="badge badge-ok">
                          Đài kỳ tới: {suggestions.nextStation.label}
                        </span>
                      )}
                      <span className="badge badge-warn">
                        v1.3 (Dual-Window Z-Score + Station + MMR) •{' '}
                        {suggestions.excludeWeakRules ? 'Đã lọc cầu Z < -1' : 'Đủ 22 cầu'}
                      </span>
                      <button
                        className="btn"
                        style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                        onClick={handleSaveSnapshot}
                        disabled={journalBusy}
                      >
                        {journalBusy ? 'Đang lưu...' : 'Chốt vào Sổ Forward-Test'}
                      </button>
                    </div>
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
                          <strong>Số Đề đẹp nhất</strong> (Top 2)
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
                                `${i.number} (Điểm xếp hạng ${i.weightedScore?.toFixed(2) ?? '-'} • ${i.confluenceCount} cầu${
                                  suggestions.aggregationMode === 'MULTI_DAY_DECAY'
                                    ? ` • ${i.activeDaysCount ?? 1}/${suggestions.windowDrawsCount} kỳ, về ${i.windowHits ?? 0} lần`
                                    : ''
                                }: ${i.matchedRules.join(', ')})`,
                            )
                            .join(' • ')}
                        </td>
                      </tr>

                      <tr>
                        <td>
                          <strong>Đề 3 Càng đẹp nhất</strong> (Top 2)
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
                                `${i.number} (Điểm xếp hạng ${i.weightedScore?.toFixed(2) ?? '-'} • ${i.confluenceCount} cầu ghép càng)`,
                            )
                            .join(' • ')}
                        </td>
                      </tr>

                      <tr>
                        <td>
                          <strong>Số Lô đẹp nhất</strong> (Top 3)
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
                                `${i.number} (Điểm xếp hạng ${i.weightedScore?.toFixed(2) ?? '-'} • ${i.confluenceCount} cầu${
                                  suggestions.aggregationMode === 'MULTI_DAY_DECAY'
                                    ? ` • ${i.activeDaysCount ?? 1}/${suggestions.windowDrawsCount} kỳ, về ${i.windowHits ?? 0} lần`
                                    : ''
                                }, chưa về ${i.currentGapDraws ?? '?'} kỳ)`,
                            )
                            .join(' • ')}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {suggestions.nextActualDraw && (
                    <div
                      className="alert"
                      style={{
                        marginTop: 12,
                        marginBottom: 0,
                        background: 'rgba(15, 23, 42, 0.55)',
                        border: '1px solid rgba(148, 163, 184, 0.35)',
                      }}
                    >
                      <strong>
                        Đối chiếu kỳ thực tế kế tiếp ({suggestions.nextActualDraw.drawDate}):
                      </strong>{' '}
                      Đề về{' '}
                      <span className="mono" style={{ fontWeight: 700, color: '#6ee7b7' }}>
                        {suggestions.nextActualDraw.actualDe ?? '—'}
                      </span>{' '}
                      (3 càng:{' '}
                      <span className="mono" style={{ fontWeight: 700, color: '#fcd34d' }}>
                        {suggestions.nextActualDraw.actualDe3Cang ?? '—'}
                      </span>
                      ) • Top 2 Đề:{' '}
                      <strong>
                        {suggestions.nextActualDraw.topDeHits.length > 0
                          ? `Trúng ${suggestions.nextActualDraw.topDeHits.join(', ')}`
                          : 'Không trúng'}
                      </strong>{' '}
                      • Top 2 Ba càng:{' '}
                      <strong>
                        {suggestions.nextActualDraw.topDe3CangHits.length > 0
                          ? `Trúng ${suggestions.nextActualDraw.topDe3CangHits.join(', ')}`
                          : 'Không trúng'}
                      </strong>{' '}
                      • Top 3 Lô:{' '}
                      <strong>
                        {suggestions.nextActualDraw.topLoHits.length > 0
                          ? `Trúng ${suggestions.nextActualDraw.topLoHits.length}/3 (${suggestions.nextActualDraw.topLoHits.join(', ')})`
                          : '0/3'}
                      </strong>
                    </div>
                  )}

                  {suggestions.ruleDiagnostics && suggestions.ruleDiagnostics.length > 0 && (
                    <div
                      style={{
                        marginTop: 10,
                        fontSize: '0.78rem',
                        color: '#94a3b8',
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 6,
                        alignItems: 'center',
                      }}
                    >
                      <strong style={{ color: '#cbd5e1' }}>Sức khỏe cầu (Dual-Window Z):</strong>
                      {suggestions.ruleDiagnostics.slice(0, 6).map((d: any) => (
                        <span
                          key={d.ruleId}
                          className={`badge ${d.blendedZ >= 0 ? 'badge-ok' : 'badge-warn'}`}
                          style={{ fontSize: '0.74rem' }}
                        >
                          {RULE_LABELS[d.ruleId] ?? d.ruleId}: Z={d.blendedZ >= 0 ? '+' : ''}
                          {d.blendedZ} (×{d.weight.toFixed(2)})
                        </span>
                      ))}
                      {suggestions.ruleDiagnostics.filter((d: any) => d.excluded).length > 0 && (
                        <span className="badge badge-danger" style={{ fontSize: '0.74rem' }}>
                          Đã loại {suggestions.ruleDiagnostics.filter((d: any) => d.excluded).length} cầu âm:{' '}
                          {suggestions.ruleDiagnostics
                            .filter((d: any) => d.excluded)
                            .map((d: any) => `${RULE_LABELS[d.ruleId] ?? d.ruleId} (Z=${d.blendedZ})`)
                            .join(', ')}
                        </span>
                      )}
                    </div>
                  )}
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
                      <th>Phương pháp</th>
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
                        <td style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                          {formatRuleNames(item.matchedRules ?? [])}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div
                  style={{
                    marginTop: 12,
                    padding: '10px 12px',
                    borderRadius: 8,
                    background: 'rgba(56, 189, 248, 0.08)',
                    border: '1px solid rgba(56, 189, 248, 0.25)',
                    fontSize: '0.8rem',
                    color: '#cbd5e1',
                  }}
                >
                  <strong style={{ color: '#7dd3fc' }}>Note phương pháp soi cầu Lô liên quan:</strong>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                    {(suggestions.activeSignals ?? [])
                      .filter((s: any) => s.category === 'LO')
                      .map((sig: any) => (
                        <li key={sig.ruleId} style={{ marginBottom: 4 }}>
                          <strong>{RULE_LABELS[sig.ruleId] ?? sig.ruleName}:</strong> {sig.evidence}
                        </li>
                      ))}
                  </ul>
                </div>
              </div>

              <div className="card" style={{ background: '#0d1526' }}>
                <h3>Gợi ý Đề (2 số cuối Giải ĐB)</h3>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Số Đề</th>
                      <th>Đồng thuận</th>
                      <th>Phương pháp</th>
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
                          {formatRuleNames(item.matchedRules ?? [])}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div
                  style={{
                    marginTop: 12,
                    padding: '10px 12px',
                    borderRadius: 8,
                    background: 'rgba(16, 185, 129, 0.08)',
                    border: '1px solid rgba(16, 185, 129, 0.25)',
                    fontSize: '0.8rem',
                    color: '#cbd5e1',
                  }}
                >
                  <strong style={{ color: '#6ee7b7' }}>Note phương pháp soi cầu Đề liên quan:</strong>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                    {(suggestions.activeSignals ?? [])
                      .filter((s: any) => s.category === 'DE')
                      .map((sig: any) => (
                        <li key={sig.ruleId} style={{ marginBottom: 4 }}>
                          <strong>{RULE_LABELS[sig.ruleId] ?? sig.ruleName}:</strong> {sig.evidence}
                        </li>
                      ))}
                  </ul>
                </div>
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

      <div className="card" style={{ marginBottom: 16 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 12,
          }}
        >
          <h2 style={{ margin: 0 }}>
            2. Sổ theo dõi Thực chiến (Forward-Testing Journal — Top 2 Đề / Top 2 Ba càng / Top 3 Lô)
          </h2>
          <button
            className="btn btn-secondary"
            onClick={handleReconcileJournal}
            disabled={journalBusy}
          >
            Đối soát kỳ mới ngay
          </button>
        </div>

        {journalMsg && (
          <div
            className="alert"
            style={{
              marginTop: 0,
              marginBottom: 12,
              background: 'rgba(56, 189, 248, 0.12)',
              border: '1px solid rgba(56, 189, 248, 0.35)',
              color: '#7dd3fc',
            }}
          >
            {journalMsg}
          </div>
        )}

        {journal && (
          <>
            <div className="grid-4" style={{ marginBottom: 12 }}>
              <div className="card" style={{ background: '#0d1526', padding: 12 }}>
                <div className="metric-label">Đã đối soát / Đang chờ</div>
                <div className="metric-value" style={{ fontSize: '1.3rem' }}>
                  {journal.summary.evaluatedCount} / {journal.summary.pendingCount}
                </div>
              </div>
              <div className="card" style={{ background: '#0d1526', padding: 12 }}>
                <div className="metric-label">Trúng Đề (Top 2)</div>
                <div className="metric-value" style={{ fontSize: '1.3rem', color: '#6ee7b7' }}>
                  {journal.summary.deHits} ({(journal.summary.deHitRate * 100).toFixed(1)}%)
                </div>
              </div>
              <div className="card" style={{ background: '#0d1526', padding: 12 }}>
                <div className="metric-label">Trúng 3 Càng (Top 2)</div>
                <div className="metric-value" style={{ fontSize: '1.3rem', color: '#fcd34d' }}>
                  {journal.summary.de3CangHits} ({(journal.summary.de3CangHitRate * 100).toFixed(1)}%)
                </div>
              </div>
              <div className="card" style={{ background: '#0d1526', padding: 12 }}>
                <div className="metric-label">Kỳ có ≥1 Lô (Top 3)</div>
                <div className="metric-value" style={{ fontSize: '1.3rem', color: '#7dd3fc' }}>
                  {journal.summary.loAnyHitDraws} ({(journal.summary.loAnyHitRate * 100).toFixed(1)}%)
                </div>
              </div>
            </div>

            {journal.entries.length === 0 ? (
              <p className="subtitle">
                Chưa có bản ghi nào. Hãy bấm <strong>&quot;Chốt vào Sổ Forward-Test&quot;</strong> ở
                bảng Thống kê nhanh phía trên để bắt đầu theo dõi thực tế!
              </p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Ngày chốt</th>
                    <th>Top 2 Đề</th>
                    <th>Top 2 Ba càng</th>
                    <th>Top 3 Lô</th>
                    <th>Kỳ đối soát</th>
                    <th>Kết quả Đề / 3C</th>
                    <th>Đánh giá</th>
                  </tr>
                </thead>
                <tbody>
                  {journal.entries.map((e: any) => (
                    <tr key={e.id}>
                      <td className="mono">{e.asOfDate}</td>
                      <td className="mono">{(e.topDe ?? []).join(', ')}</td>
                      <td className="mono">{(e.topDe3Cang ?? []).join(', ')}</td>
                      <td className="mono">{(e.topLo ?? []).join(', ')}</td>
                      <td className="mono">{e.evaluatedDrawDate ?? 'Đang chờ...'}</td>
                      <td className="mono">
                        {e.actualDe ? `${e.actualDe} / ${e.actualDe3Cang ?? '—'}` : '—'}
                      </td>
                      <td>
                        {e.status === 'pending' ? (
                          <span className="badge badge-warn">Chờ kết quả</span>
                        ) : (
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                            <span className={`badge ${e.deHit ? 'badge-ok' : 'badge-danger'}`}>
                              Đề: {e.deHit ? 'Trúng' : 'Trượt'}
                            </span>
                            <span className={`badge ${e.de3CangHit ? 'badge-ok' : 'badge-danger'}`}>
                              3C: {e.de3CangHit ? 'Trúng' : 'Trượt'}
                            </span>
                            <span
                              className={`badge ${(e.loHitsCount ?? 0) > 0 ? 'badge-ok' : 'badge-danger'}`}
                            >
                              Lô: {e.loHitsCount ?? 0}/3
                              {(e.loHitNumbers ?? []).length > 0
                                ? ` (${e.loHitNumbers.join(',')})`
                                : ''}
                            </span>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h2>3. Kiểm định độ chính xác Bộ Top-K (End-to-End Ensemble Backtest)</h2>
        <p className="subtitle" style={{ marginBottom: 12 }}>
          Đánh giá Walk-Forward Out-of-Sample trực tiếp trên bộ <strong>Top 3 Lô (lọc gan)</strong>,{' '}
          <strong>Top 2 Đề</strong> và <strong>Top 2 Đề 3 càng</strong> sau khi đã kết hợp Dual-Window Z-Score,
          Station-Aware Momentum &amp; MMR Diversity.
        </p>
        <div className="form-row">
          <div className="field">
            <label>Số kỳ đánh giá Out-of-Sample</label>
            <select value={ensDraws} onChange={(e) => setEnsDraws(Number(e.target.value))}>
              <option value={100}>100 kỳ gần nhất</option>
              <option value={200}>200 kỳ gần nhất</option>
              <option value={300}>300 kỳ gần nhất</option>
              <option value={500}>500 kỳ gần nhất</option>
            </select>
          </div>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: '0.86rem',
              color: '#cbd5e1',
              cursor: 'pointer',
              paddingBottom: 6,
            }}
          >
            <input
              type="checkbox"
              checked={ensExcludeWeak}
              onChange={(e) => setEnsExcludeWeak(e.target.checked)}
            />
            Lọc cầu đang âm (Z &lt; -1.0)
          </label>
          <button className="btn" onClick={handleRunEnsembleBacktest} disabled={ensLoading}>
            {ensLoading ? 'Đang chạy Ensemble Backtest...' : 'Chạy Kiểm định Bộ Top-K'}
          </button>
        </div>

        {ensErr && <div className="alert alert-error">{ensErr}</div>}

        {ensResult && (
          <div>
            <p className="subtitle" style={{ marginBottom: 10 }}>
              {ensResult.summary} • <code>{ensResult.algorithmVersion}</code>
            </p>
            <table className="table">
              <thead>
                <tr>
                  <th>Hạng mục Top-K</th>
                  <th>Số kỳ chấm</th>
                  <th>Số kỳ trúng</th>
                  <th>Thực tế (%)</th>
                  <th>Ngẫu nhiên (%)</th>
                  <th>Chênh lệch</th>
                  <th>Z-score</th>
                  <th>p-value</th>
                </tr>
              </thead>
              <tbody>
                {(ensResult.buckets ?? []).map((b: any) => (
                  <tr key={b.label}>
                    <td>
                      <strong>{b.label}</strong>
                      {b.avgHitsPerDraw !== undefined && (
                        <span style={{ color: '#94a3b8', fontSize: '0.8rem', marginLeft: 6 }}>
                          (TB {b.avgHitsPerDraw} con/kỳ)
                        </span>
                      )}
                    </td>
                    <td className="mono">{b.evaluatedDraws}</td>
                    <td className="mono">{b.hits}</td>
                    <td className="mono" style={{ fontWeight: 700, color: '#38bdf8' }}>
                      {(b.empiricalHitRate * 100).toFixed(2)}%
                    </td>
                    <td className="mono">{(b.theoreticalBaselineRate * 100).toFixed(2)}%</td>
                    <td
                      className="mono"
                      style={{ color: b.diffVsBaseline >= 0 ? '#6ee7b7' : '#fda4af' }}
                    >
                      {b.diffVsBaseline >= 0 ? '+' : ''}
                      {(b.diffVsBaseline * 100).toFixed(2)}%
                    </td>
                    <td className="mono">{b.zStatistic}</td>
                    <td className="mono">
                      {b.pValue}
                      {b.hitRateCi95 && (
                        <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                          CI95 [{(b.hitRateCi95.lower * 100).toFixed(2)}%, {(b.hitRateCi95.upper * 100).toFixed(2)}%] • MDE ±
                          {(b.minDetectableDiff * 100).toFixed(2)}%
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h2>4. Walk-Forward Historical Backtest (25 quy tắc đơn lẻ vs Ngẫu nhiên lý thuyết)</h2>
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
            {btLoading ? 'Đang chạy Backtest...' : 'Chạy Backtest 25 phương pháp'}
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
                  <th>p-value (thô)</th>
                  <th>p hiệu chỉnh FDR</th>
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
                    <td className="mono" style={{ fontWeight: m.fdrSignificant ? 700 : 400 }}>
                      {m.pValueAdjBH !== undefined ? m.pValueAdjBH.toFixed(4) : '-'}
                      {m.fdrSignificant ? ' ✔' : ''}
                    </td>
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
