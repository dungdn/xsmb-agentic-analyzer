import { useEffect, useState } from 'react';
import { api, CoverageAudit, DatasetSummary, DrawDetail } from '../api/client';

export function OverviewTab() {
  const [summary, setSummary] = useState<DatasetSummary | null>(null);
  const [summaryErr, setSummaryErr] = useState<string | null>(null);

  const [fromDate, setFromDate] = useState('2025-01-01');
  const [toDate, setToDate] = useState('2026-12-04');
  const [coverage, setCoverage] = useState<CoverageAudit | null>(null);
  const [covErr, setCovErr] = useState<string | null>(null);

  const [lookupDate, setLookupDate] = useState('2026-12-04');
  const [draw, setDraw] = useState<DrawDetail | null>(null);
  const [drawErr, setDrawErr] = useState<string | null>(null);

  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [syncErr, setSyncErr] = useState<string | null>(null);

  function loadSummary() {
    api
      .getDatasetSummary()
      .then((data) => {
        setSummary(data);
        if (data.latestDrawDate) {
          setLookupDate(data.latestDrawDate);
          setToDate(data.latestDrawDate);
        }
      })
      .catch((err: Error) => setSummaryErr(err.message));
  }

  useEffect(() => {
    loadSummary();
  }, []);

  async function handleSyncRss() {
    setSyncing(true);
    setSyncMsg(null);
    setSyncErr(null);
    try {
      const res = await api.syncRss(false);
      let reconcileText = '';
      try {
        const rec = await api.reconcileJournal();
        if (rec.newlyEvaluated > 0) {
          reconcileText = ` • Đã tự động chấm điểm ${rec.newlyEvaluated} bản ghi Forward-Test.`;
        }
      } catch {
        // Bỏ qua nếu local heuristics đang tắt
      }
      setSyncMsg(
        `Đồng bộ RSS thành công: quét ${res.recordsSeen} kỳ, thêm mới ${res.recordsCreated} kỳ (bỏ qua ${res.recordsSkippedExisting} kỳ đã có).${reconcileText}`,
      );
      loadSummary();
    } catch (err) {
      setSyncErr(err instanceof Error ? err.message : String(err));
    } finally {
      setSyncing(false);
    }
  }

  async function handleAuditCoverage() {
    setCovErr(null);
    try {
      const res = await api.auditCoverage(fromDate, toDate);
      setCoverage(res);
    } catch (err) {
      setCovErr(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleLookupDraw() {
    setDrawErr(null);
    try {
      const res = await api.getDrawByDate(lookupDate);
      setDraw(res);
    } catch (err) {
      setDrawErr(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div>
      {summaryErr && (
        <div className="alert alert-error">
          Không kết nối được tới Backend API (`http://localhost:3000`): {summaryErr}
        </div>
      )}

      <div className="grid-4">
        <div className="card">
          <div className="metric-label">Tổng số kỳ quay</div>
          <div className="metric-value">{summary ? summary.totalDraws.toLocaleString() : '—'}</div>
        </div>
        <div className="card">
          <div className="metric-label">Tổng bản ghi giải</div>
          <div className="metric-value">{summary ? summary.totalResults.toLocaleString() : '—'}</div>
        </div>
        <div className="card">
          <div className="metric-label">Ngày sớm nhất</div>
          <div className="metric-value mono">{summary?.earliestDrawDate ?? '—'}</div>
        </div>
        <div className="card">
          <div className="metric-label">Ngày mới nhất</div>
          <div className="metric-value mono">{summary?.latestDrawDate ?? '—'}</div>
        </div>
      </div>

      <div
        className="card"
        style={{
          marginBottom: 18,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <h3 style={{ margin: '0 0 4px' }}>Đồng bộ dữ liệu XSMB mới nhất (Post-draw RSS)</h3>
          <p className="subtitle" style={{ margin: 0 }}>
            Kéo kỳ quay mới từ RSS feed (tuân thủ mốc chốt sau 19:00 UTC+7) và tự động đối soát Sổ
            Forward-Testing.
          </p>
        </div>
        <button className="btn" onClick={handleSyncRss} disabled={syncing}>
          {syncing ? 'Đang đồng bộ RSS...' : 'Đồng bộ RSS ngay'}
        </button>
      </div>
      {syncMsg && (
        <div
          className="alert"
          style={{
            marginTop: -8,
            marginBottom: 16,
            background: 'rgba(16, 185, 129, 0.12)',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            color: '#6ee7b7',
          }}
        >
          {syncMsg}
        </div>
      )}
      {syncErr && (
        <div className="alert alert-error" style={{ marginTop: -8, marginBottom: 16 }}>
          {syncErr}
        </div>
      )}

      <div className="grid-2">
        <div className="card">
          <h2>Kiểm tra độ phủ dữ liệu (Data Quality)</h2>
          <div className="form-row">
            <div className="field">
              <label>Từ ngày</label>
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            </div>
            <div className="field">
              <label>Đến ngày</label>
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </div>
            <button className="btn" onClick={handleAuditCoverage}>
              Kiểm tra độ phủ
            </button>
          </div>
          {covErr && <div className="alert alert-error">{covErr}</div>}
          {coverage && (
            <table className="table">
              <tbody>
                <tr>
                  <th>Tổng ngày lịch</th>
                  <td>{coverage.totalCalendarDays}</td>
                </tr>
                <tr>
                  <th>Ngày nghỉ lễ/Tết loại trừ</th>
                  <td>{coverage.calendarExceptionCount}</td>
                </tr>
                <tr>
                  <th>Số kỳ quay thực tế / kỳ vọng</th>
                  <td>
                    {coverage.drawCount} / {coverage.expectedDrawDays} (
                    {(coverage.coverageRatio * 100).toFixed(2)}%)
                  </td>
                </tr>
                <tr>
                  <th>Ngày khuyết chưa có dữ liệu</th>
                  <td>
                    <span className={`badge ${coverage.missingDrawCount === 0 ? 'badge-ok' : 'badge-warn'}`}>
                      {coverage.missingDrawCount}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          )}
        </div>

        <div className="card">
          <h2>Tra cứu 27 giải theo ngày mở thưởng</h2>
          <div className="form-row">
            <div className="field">
              <label>Ngày quay (YYYY-MM-DD)</label>
              <input type="date" value={lookupDate} onChange={(e) => setLookupDate(e.target.value)} />
            </div>
            <button className="btn" onClick={handleLookupDraw}>
              Tra cứu
            </button>
          </div>
          {drawErr && <div className="alert alert-error">{drawErr}</div>}
          {draw && (
            <div>
              <p className="subtitle" style={{ marginBottom: 10 }}>
                Đài: <strong>{draw.stationCode ?? 'N/A'}</strong> • Nguồn:{' '}
                <span className="mono">{draw.source.code}</span>
              </p>
              <table className="table">
                <thead>
                  <tr>
                    <th>Giải</th>
                    <th>Kết quả (bảo toàn leading zero)</th>
                  </tr>
                </thead>
                <tbody>
                  {['DB', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7'].map((tier) => (
                    <tr key={tier}>
                      <th>{tier}</th>
                      <td className="mono">
                        {draw.results
                          .filter((r) => r.prizeCode === tier)
                          .map((r) => r.resultValue)
                          .join('  •  ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
