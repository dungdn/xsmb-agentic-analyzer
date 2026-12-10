import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, FrequencyResponse, GapResponse } from '../api/client';

export function AnalyticsTab() {
  const [fromDate, setFromDate] = useState('2020-01-01');
  const [toDate, setToDate] = useState('2026-12-04');
  const [prizeCodes, setPrizeCodes] = useState('DB');
  const [mode, setMode] = useState<'last2' | 'last_digit'>('last_digit');
  const [freqData, setFreqData] = useState<FrequencyResponse | null>(null);
  const [freqErr, setFreqErr] = useState<string | null>(null);
  const [loadingFreq, setLoadingFreq] = useState(false);

  const [targetNumber, setTargetNumber] = useState('68');
  const [scope, setScope] = useState<'DB_ONLY' | 'ALL_27_PRIZES'>('ALL_27_PRIZES');
  const [gapData, setGapData] = useState<GapResponse | null>(null);
  const [gapErr, setGapErr] = useState<string | null>(null);
  const [loadingGap, setLoadingGap] = useState(false);

  const [hmStation, setHmStation] = useState('ALL');
  const [hmPrizes, setHmPrizes] = useState('DB,G1,G2,G3,G4,G5,G6,G7');
  const [hmMetric, setHmMetric] = useState<'count' | 'zScore' | 'gap'>('gap');
  const [heatmap, setHeatmap] = useState<any>(null);
  const [hmErr, setHmErr] = useState<string | null>(null);
  const [loadingHm, setLoadingHm] = useState(false);

  async function handleLoadHeatmap() {
    setLoadingHm(true);
    setHmErr(null);
    try {
      const res = await api.getHeatmap({
        fromDate,
        toDate,
        prizeCodes: hmPrizes,
        stationCode: hmStation,
      });
      setHeatmap(res);
    } catch (err) {
      setHmErr(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingHm(false);
    }
  }

  function getCellBg(cell: any): string {
    if (!heatmap) return '#1e293b';
    if (hmMetric === 'gap') {
      const ratio = heatmap.maxGap > 0 ? cell.currentGapDraws / heatmap.maxGap : 0;
      if (cell.currentGapDraws >= 12) return `rgba(244, 63, 94, ${0.28 + ratio * 0.52})`;
      return `rgba(56, 189, 248, ${0.08 + ratio * 0.35})`;
    }
    if (hmMetric === 'zScore') {
      const z = cell.zScore;
      const intensity = Math.min(1, Math.abs(z) / 2.5);
      return z >= 0
        ? `rgba(16, 185, 129, ${0.1 + intensity * 0.55})`
        : `rgba(244, 63, 94, ${0.1 + intensity * 0.55})`;
    }
    const span = Math.max(1, heatmap.maxCount - heatmap.minCount);
    const ratio = (cell.count - heatmap.minCount) / span;
    return `rgba(56, 189, 248, ${0.08 + ratio * 0.58})`;
  }

  async function handleRunFrequency() {
    setLoadingFreq(true);
    setFreqErr(null);
    try {
      const res = await api.getFrequency({ fromDate, toDate, prizeCodes, mode });
      setFreqData(res);
    } catch (err) {
      setFreqErr(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingFreq(false);
    }
  }

  async function handleRunGap() {
    setLoadingGap(true);
    setGapErr(null);
    try {
      const res = await api.getGaps({ fromDate, toDate, targetNumber, scope });
      setGapData(res);
    } catch (err) {
      setGapErr(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingGap(false);
    }
  }

  return (
    <div>
      <div className="card" style={{ marginBottom: 16 }}>
        <h2>Phân phối tần suất thực nghiệm (0–9 hoặc 00–99)</h2>
        <div className="form-row">
          <div className="field">
            <label>Từ ngày</label>
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </div>
          <div className="field">
            <label>Đến ngày</label>
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
          <div className="field">
            <label>Giải</label>
            <select value={prizeCodes} onChange={(e) => setPrizeCodes(e.target.value)}>
              <option value="DB">Chỉ Giải Đặc Biệt (DB)</option>
              <option value="DB,G1,G2,G3,G4,G5,G6,G7">Toàn bộ 27 giải</option>
              <option value="G7">Chỉ Giải Bảy (G7)</option>
            </select>
          </div>
          <div className="field">
            <label>Chế độ</label>
            <select value={mode} onChange={(e) => setMode(e.target.value as 'last2' | 'last_digit')}>
              <option value="last_digit">Chữ số cuối (0–9)</option>
              <option value="last2">2 chữ số cuối (00–99)</option>
            </select>
          </div>
          <button className="btn" onClick={handleRunFrequency} disabled={loadingFreq}>
            {loadingFreq ? 'Đang tính...' : 'Chạy phân tích'}
          </button>
        </div>

        {freqErr && <div className="alert alert-error">{freqErr}</div>}

        {freqData && (
          <div>
            <p className="subtitle" style={{ marginBottom: 14 }}>
              {freqData.summary} • Kỳ vọng đều mỗi nhóm:{' '}
              <strong>{freqData.result.expectedCountPerBin.toFixed(1)}</strong>
            </p>
            <div style={{ width: '100%', height: 320 }}>
              <ResponsiveContainer>
                <BarChart data={freqData.result.bins}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#273549" />
                  <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      background: '#111827',
                      border: '1px solid #334155',
                      borderRadius: 8,
                    }}
                  />
                  <ReferenceLine
                    y={freqData.result.expectedCountPerBin}
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                    label={{ value: 'Kỳ vọng đều', fill: '#f59e0b', fontSize: 12 }}
                  />
                  <Bar dataKey="count" fill="#38bdf8" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <h2>Phân tích khoảng cách xuất hiện (Inter-Arrival Gap vs Geometric Distribution)</h2>
        <div className="form-row">
          <div className="field">
            <label>Bộ 2 số (00–99)</label>
            <input
              type="text"
              maxLength={2}
              value={targetNumber}
              onChange={(e) => setTargetNumber(e.target.value)}
              style={{ width: 90 }}
            />
          </div>
          <div className="field">
            <label>Phạm vi</label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as 'DB_ONLY' | 'ALL_27_PRIZES')}
            >
              <option value="ALL_27_PRIZES">Toàn bộ 27 giải (p = 1 - 0.99^27 ≈ 23.77%)</option>
              <option value="DB_ONLY">Chỉ Giải Đặc Biệt (p = 1.00%)</option>
            </select>
          </div>
          <button className="btn" onClick={handleRunGap} disabled={loadingGap}>
            {loadingGap ? 'Đang tính...' : 'Phân tích khoảng cách'}
          </button>
        </div>

        {gapErr && <div className="alert alert-error">{gapErr}</div>}

        {gapData && (
          <div>
            <table className="table">
              <tbody>
                <tr>
                  <th>Số kỳ xuất hiện / Tổng kỳ</th>
                  <td>
                    {gapData.result.hitDrawCount} / {gapData.result.totalDrawsAnalyzed} (
                    {(gapData.result.empiricalDrawHitRate * 100).toFixed(2)}% vs lý thuyết{' '}
                    {(gapData.result.theoreticalDrawHitRate * 100).toFixed(2)}%)
                  </td>
                </tr>
                <tr>
                  <th>Khoảng cách TB thực tế vs Lý thuyết Hình học</th>
                  <td>
                    {gapData.result.gapStats.meanGap?.toFixed(3) ?? '—'} kỳ vs{' '}
                    <strong>{gapData.result.gapStats.theoreticalMeanGap.toFixed(3)} kỳ</strong>
                  </td>
                </tr>
                <tr>
                  <th>Khoảng cách lớn nhất / Hiện tại kể từ lần về gần nhất</th>
                  <td>
                    Max: {gapData.result.gapStats.maxGap ?? '—'} kỳ • Hiện tại:{' '}
                    {gapData.result.currentGapSinceLastHit ?? '—'} kỳ (lần cuối:{' '}
                    {gapData.result.lastHitDate ?? '—'})
                  </td>
                </tr>
              </tbody>
            </table>
            <div className="alert alert-warn">{gapData.result.gamblersFallacyWarning}</div>
          </div>
        )}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>Bảng nhiệt Heatmap 10×10 (00–99) &amp; Lọc theo Đài mở thưởng</h2>
        <div className="form-row">
          <div className="field">
            <label>Đài mở thưởng</label>
            <select value={hmStation} onChange={(e) => setHmStation(e.target.value)}>
              <option value="ALL">Tất cả 6 đài (Cả tuần)</option>
              <option value="HANOI">Hà Nội (Thứ 2 &amp; Thứ 5)</option>
              <option value="QUANGNINH">Quảng Ninh (Thứ 3)</option>
              <option value="BACNINH">Bắc Ninh (Thứ 4)</option>
              <option value="HAIPHONG">Hải Phòng (Thứ 6)</option>
              <option value="NAMDINH">Nam Định (Thứ 7)</option>
              <option value="THAIBINH">Thái Bình (Chủ Nhật)</option>
            </select>
          </div>
          <div className="field">
            <label>Phạm vi giải</label>
            <select value={hmPrizes} onChange={(e) => setHmPrizes(e.target.value)}>
              <option value="DB,G1,G2,G3,G4,G5,G6,G7">Toàn bộ 27 giải (Lô)</option>
              <option value="DB">Chỉ Giải Đặc Biệt (Đề)</option>
            </select>
          </div>
          <div className="field">
            <label>Chế độ màu</label>
            <select
              value={hmMetric}
              onChange={(e) => setHmMetric(e.target.value as 'count' | 'zScore' | 'gap')}
            >
              <option value="gap">Lô gan (số kỳ chưa về — đỏ nếu ≥12)</option>
              <option value="count">Tần suất xuất hiện</option>
              <option value="zScore">Z-score (xanh vượt / đỏ thiếu kỳ vọng)</option>
            </select>
          </div>
          <button className="btn" onClick={handleLoadHeatmap} disabled={loadingHm}>
            {loadingHm ? 'Đang tải...' : 'Vẽ Heatmap 10×10'}
          </button>
        </div>

        {hmErr && <div className="alert alert-error">{hmErr}</div>}

        {heatmap && (
          <div>
            <p className="subtitle" style={{ marginBottom: 12 }}>
              Đài: <strong>{heatmap.stationCode}</strong> • {heatmap.totalDraws} kỳ quay (
              {heatmap.fromDate} → {heatmap.toDate}) • Kỳ vọng đều mỗi số:{' '}
              <strong>{heatmap.expectedCountPerCell}</strong> • Gan tối đa:{' '}
              <strong>{heatmap.maxGap} kỳ</strong>
            </p>
            <div style={{ overflowX: 'auto' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '44px repeat(10, minmax(56px, 1fr))',
                  gap: 4,
                  minWidth: 640,
                }}
              >
                <div style={{ fontSize: '0.72rem', color: '#94a3b8', alignSelf: 'center' }}>Đ\Đ</div>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((tail) => (
                  <div
                    key={tail}
                    style={{
                      textAlign: 'center',
                      fontSize: '0.75rem',
                      color: '#94a3b8',
                      fontWeight: 600,
                      paddingBottom: 4,
                    }}
                  >
                    Đuôi {tail}
                  </div>
                ))}
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((head) => (
                  <div key={head} style={{ display: 'contents' }}>
                    <div
                      style={{
                        fontSize: '0.75rem',
                        color: '#94a3b8',
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                      }}
                    >
                      Đầu {head}
                    </div>
                    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((tail) => {
                      const num = `${head}${tail}`;
                      const cell = heatmap.cells[head * 10 + tail];
                      const displayVal =
                        hmMetric === 'gap'
                          ? `${cell.currentGapDraws}k`
                          : hmMetric === 'zScore'
                            ? `${cell.zScore >= 0 ? '+' : ''}${cell.zScore.toFixed(1)}`
                            : `${cell.count}`;
                      return (
                        <div
                          key={num}
                          className="mono"
                          title={`Số ${num} | Xuất hiện: ${cell.count} (kỳ vọng ${cell.expectedCount}) | Z=${cell.zScore} | Chưa về: ${cell.currentGapDraws} kỳ`}
                          style={{
                            background: getCellBg(cell),
                            border: '1px solid rgba(148, 163, 184, 0.18)',
                            borderRadius: 6,
                            padding: '6px 4px',
                            textAlign: 'center',
                          }}
                        >
                          <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{num}</div>
                          <div style={{ fontSize: '0.7rem', color: '#cbd5e1' }}>{displayVal}</div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
