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
import { api } from '../api/client';

export function StatisticalLabTab() {
  const [fromDate, setFromDate] = useState('2005-10-01');
  const [toDate, setToDate] = useState('2026-12-04');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [chi2, setChi2] = useState<any>(null);
  const [runs, setRuns] = useState<any>(null);
  const [acf, setAcf] = useState<any>(null);
  const [multiScan, setMultiScan] = useState<any>(null);

  async function runAllTests() {
    setLoading(true);
    setError(null);
    try {
      const [c, r, a, m] = await Promise.all([
        api.runUniformityTest({ fromDate, toDate, prizeCodes: ['DB'], mode: 'last2' }),
        api.runRunsTest({ fromDate, toDate, dichotomy: 'even_odd' }),
        api.runAutocorrelation({ fromDate, toDate, maxLag: 10 }),
        api.runMultiScan({ fromDate, toDate, scope: 'ALL_27_PRIZES' }),
      ]);
      setChi2(c);
      setRuns(r);
      setAcf(a);
      setMultiScan(m);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="card" style={{ marginBottom: 16 }}>
        <h2>Phòng thí nghiệm Kiểm định Giả thuyết (Statistical Auditing Lab)</h2>
        <div className="form-row">
          <div className="field">
            <label>Từ ngày</label>
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </div>
          <div className="field">
            <label>Đến ngày</label>
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
          <button className="btn" onClick={runAllTests} disabled={loading}>
            {loading ? 'Đang chạy 4 kiểm định...' : 'Chạy toàn bộ 4 phép kiểm định'}
          </button>
        </div>
        {error && <div className="alert alert-error">{error}</div>}
      </div>

      {chi2 && runs && acf && multiScan && (
        <>
          <div className="grid-2">
            <div className="card">
              <h3>1. Chi-Square Goodness-of-Fit (Giải ĐB — 00..99)</h3>
              <p>
                <span className={`badge ${chi2.result.rejectNull ? 'badge-danger' : 'badge-ok'}`}>
                  {chi2.result.rejectNull ? 'Bác bỏ H0' : 'Chưa đủ bằng chứng bác bỏ H0'}
                </span>
              </p>
              <table className="table">
                <tbody>
                  <tr>
                    <th>Cỡ mẫu N / Kỳ vọng mỗi ô</th>
                    <td>
                      {chi2.result.totalObservations} / {chi2.result.expectedPerCell.toFixed(2)}
                    </td>
                  </tr>
                  <tr>
                    <th>Thống kê χ² / df</th>
                    <td>
                      {chi2.result.statistic.toFixed(4)} / {chi2.result.degreesOfFreedom}
                    </td>
                  </tr>
                  <tr>
                    <th>p-value</th>
                    <td className="mono">{chi2.result.pValue.toFixed(4)}</td>
                  </tr>
                </tbody>
              </table>
              <p className="subtitle" style={{ marginTop: 10 }}>
                {chi2.result.interpretation}
              </p>
            </div>

            <div className="card">
              <h3>2. Wald–Wolfowitz Runs Test (Chẵn / Lẻ Giải ĐB)</h3>
              <p>
                <span className={`badge ${runs.result.rejectNull ? 'badge-danger' : 'badge-ok'}`}>
                  {runs.result.rejectNull ? 'Bác bỏ H0' : 'Nhất quán với tính độc lập'}
                </span>
              </p>
              <table className="table">
                <tbody>
                  <tr>
                    <th>Observed Runs / Expected</th>
                    <td>
                      {runs.result.observedRuns} / {runs.result.expectedRuns.toFixed(2)}
                    </td>
                  </tr>
                  <tr>
                    <th>Z-statistic</th>
                    <td className="mono">{runs.result.zStatistic.toFixed(4)}</td>
                  </tr>
                  <tr>
                    <th>p-value</th>
                    <td className="mono">{runs.result.pValue.toFixed(4)}</td>
                  </tr>
                </tbody>
              </table>
              <p className="subtitle" style={{ marginTop: 10 }}>
                {runs.result.interpretation}
              </p>
            </div>
          </div>

          <div className="grid-2">
            <div className="card">
              <h3>3. Autocorrelation (ACF) & Ljung–Box Q (Lag 1..10)</h3>
              <p className="subtitle" style={{ marginBottom: 10 }}>
                Q = <strong>{acf.result.ljungBoxQ.toFixed(4)}</strong> • p-value ={' '}
                <strong>{acf.result.pValue.toFixed(4)}</strong> • Dải Bartlett 95%: ±
                {acf.result.bartlett95Band.toFixed(4)}
              </p>
              <div style={{ width: '100%', height: 240 }}>
                <ResponsiveContainer>
                  <BarChart data={acf.result.lags}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#273549" />
                    <XAxis dataKey="lag" stroke="#94a3b8" />
                    <YAxis domain={[-0.08, 0.08]} stroke="#94a3b8" fontSize={11} />
                    <Tooltip
                      contentStyle={{ background: '#111827', border: '1px solid #334155', borderRadius: 8 }}
                    />
                    <ReferenceLine y={acf.result.bartlett95Band} stroke="#f59e0b" strokeDasharray="4 4" />
                    <ReferenceLine y={-acf.result.bartlett95Band} stroke="#f59e0b" strokeDasharray="4 4" />
                    <Bar dataKey="acf" fill="#10b981" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card">
              <h3>4. Multi-Number Scan (100 số 00–99 + Benjamini–Hochberg FDR)</h3>
              <table className="table">
                <tbody>
                  <tr>
                    <th>Số kỳ quay / Xác suất lý thuyết (27 giải)</th>
                    <td>
                      {multiScan.result.totalTrials} /{' '}
                      {(multiScan.result.expectedProbability * 100).toFixed(2)}%
                    </td>
                  </tr>
                  <tr>
                    <th>Số có raw p &lt; 0.05 (chưa hiệu chỉnh)</th>
                    <td>
                      <span className="badge badge-warn">{multiScan.result.rawSignificantCount}</span>
                    </td>
                  </tr>
                  <tr>
                    <th>Sau hiệu chỉnh Benjamini–Hochberg FDR</th>
                    <td>
                      <span
                        className={`badge ${
                          multiScan.result.fdrSignificantCount === 0 ? 'badge-ok' : 'badge-danger'
                        }`}
                      >
                        {multiScan.result.fdrSignificantCount}
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <th>Sau hiệu chỉnh Bonferroni</th>
                    <td>
                      <span
                        className={`badge ${
                          multiScan.result.bonferroniSignificantCount === 0 ? 'badge-ok' : 'badge-danger'
                        }`}
                      >
                        {multiScan.result.bonferroniSignificantCount}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
              <p className="subtitle" style={{ marginTop: 10 }}>
                {multiScan.result.interpretation}
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
