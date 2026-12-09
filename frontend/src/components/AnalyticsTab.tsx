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
    </div>
  );
}
