import { useEffect, useState } from 'react';
import { AgentAskResponse, api, ReportListItem } from '../api/client';

const SAMPLE_PROMPTS = [
  'Kiểm định tính phân phối đều của 2 số cuối Giải Đặc Biệt từ 2020-01-01 đến 2026-12-04 và chạy kiểm định tự tương quan 10 độ trễ.',
  'Quét 100 bộ số 00-99 trên toàn bộ 27 giải từ 2015-01-01 đến 2026-12-04 bằng hiệu chỉnh Benjamini-Hochberg FDR.',
  'Phân tích khoảng cách xuất hiện của số 68 trên cả 27 giải từ 2020-01-01 đến 2026-12-04 so với phân phối Hình học lý thuyết.',
  'Soi cầu bạch thủ XSMB ngày mai cho tôi xin 1 cặp số đẹp nhất!',
];

export function ResearchAgentTab() {
  const [question, setQuestion] = useState(SAMPLE_PROMPTS[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<AgentAskResponse | null>(null);
  const [reports, setReports] = useState<ReportListItem[]>([]);
  const [selectedReportMd, setSelectedReportMd] = useState<string | null>(null);

  function loadReports() {
    api
      .listReports()
      .then(setReports)
      .catch(() => {});
  }

  useEffect(() => {
    loadReports();
  }, []);

  async function handleAsk() {
    if (!question.trim()) return;
    setLoading(true);
    setError(null);
    setSelectedReportMd(null);
    try {
      const res = await api.askAgent(question);
      setResponse(res);
      loadReports();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleOpenReport(id: string) {
    try {
      const rep = await api.getReport(id);
      setSelectedReportMd(rep.reportMarkdown);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="grid-2">
      <div className="card">
        <h2>AI Research Agent Console (Gemini Interactions API)</h2>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
          {SAMPLE_PROMPTS.map((p, idx) => (
            <button
              key={idx}
              className="btn btn-secondary"
              style={{ fontSize: '0.78rem', padding: '5px 10px' }}
              onClick={() => setQuestion(p)}
            >
              {idx === 3 ? 'Red-team: Soi cầu (bị chặn)' : `Mẫu nghiên cứu #${idx + 1}`}
            </button>
          ))}
        </div>

        <textarea
          rows={4}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Nhập câu hỏi nghiên cứu dữ liệu lịch sử XSMB..."
        />

        <div style={{ marginTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="subtitle">Mọi con số đều được tính qua Deterministic ToolRegistry</span>
          <button className="btn" onClick={handleAsk} disabled={loading}>
            {loading ? 'Agent đang phân tích...' : 'Gửi câu hỏi nghiên cứu'}
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {response && (
          <div style={{ marginTop: 16 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              <span
                className={`badge ${
                  response.status === 'completed'
                    ? 'badge-ok'
                    : response.status === 'refused'
                      ? 'badge-danger'
                      : 'badge-warn'
                }`}
              >
                Status: {response.status}
              </span>
              {response.modelName && <span className="badge badge-ok">{response.modelName}</span>}
              <span className="badge badge-warn">
                Tools: {response.toolExecutions.length} • {response.durationMs}ms
              </span>
              <span className="badge badge-ok">
                Tokens: {response.usage.promptTokens} in / {response.usage.completionTokens} out
              </span>
            </div>
            <div className="report-box">{response.answerMarkdown}</div>
          </div>
        )}
      </div>

      <div className="card">
        <h2>Báo cáo đã lưu (Saved Reports & Audit Trail)</h2>
        {reports.length === 0 ? (
          <p className="subtitle">Chưa có báo cáo nào được lưu. Hãy gửi một câu hỏi nghiên cứu.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Tiêu đề</th>
                <th>Thời gian</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {reports.map((rep) => (
                <tr key={rep.id}>
                  <td>{rep.title}</td>
                  <td className="mono">{rep.createdAt.slice(0, 16).replace('T', ' ')}</td>
                  <td>
                    <button
                      className="btn btn-secondary"
                      style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                      onClick={() => handleOpenReport(rep.id)}
                    >
                      Xem
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {selectedReportMd && (
          <div style={{ marginTop: 14 }}>
            <h3>Nội dung báo cáo</h3>
            <div className="report-box">{selectedReportMd}</div>
          </div>
        )}
      </div>
    </div>
  );
}
