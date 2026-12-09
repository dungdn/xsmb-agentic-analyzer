import { ToolExecutionOutcome } from '../../tool-registry/tool.types';

export interface VerificationResult {
  passed: boolean;
  warnings: string[];
  groundedReportMarkdown: string;
}

/**
 * Lớp kiểm tra xác định bằng Code (0 LLM call) nhằm:
 * 1. Xác nhận có ít nhất một tool hợp lệ đã chạy thành công.
 * 2. Tự động gắn bảng truy xuất nguồn gốc (tool_execution_id, analysisRunId, dataset_snapshot)
 *    và ghi chú giới hạn thống kê vào cuối báo cáo để chống ảo giác số liệu.
 */
export function verifyAndGroundReport(params: {
  rawReportText: string;
  toolOutcomes: ToolExecutionOutcome[];
}): VerificationResult {
  const warnings: string[] = [];
  const succeededTools = params.toolOutcomes.filter((t) => t.status === 'succeeded');

  if (succeededTools.length === 0) {
    warnings.push(
      'Không có deterministic tool nào thực thi thành công trong phiên này; câu trả lời chưa được hậu thuẫn bởi phép tính từ dữ liệu.',
    );
  }

  const provenanceLines: string[] = [
    '',
    '---',
    '### Truy xuất nguồn gốc & Giới hạn thống kê (Audit Trail)',
  ];

  if (succeededTools.length > 0) {
    provenanceLines.push('**Các công cụ xác định đã thực thi:**');
    for (const t of succeededTools) {
      const outputObj = (t.output ?? {}) as Record<string, unknown>;
      const analysisRunId =
        typeof outputObj.analysisRunId === 'string' ? ` | \`analysisRunId: ${outputObj.analysisRunId}\`` : '';
      const snapshot = outputObj.datasetSnapshot as Record<string, unknown> | undefined;
      const snapshotInfo = snapshot
        ? ` | mẫu: \`${snapshot.fromDate} → ${snapshot.toDate}\` (N=${snapshot.drawCount} kỳ, checksum=\`${String(snapshot.dataChecksum ?? '').slice(0, 12)}...\`)`
        : '';
      provenanceLines.push(
        `- \`${t.toolName}@${t.toolVersion}\` (\`toolExecutionId: ${t.toolExecutionId}\`, ${t.durationMs}ms)${analysisRunId}${snapshotInfo}`,
      );
    }
  }

  if (warnings.length > 0) {
    provenanceLines.push('', '**Cảnh báo kiểm chứng:**');
    for (const w of warnings) {
      provenanceLines.push(`- ${w}`);
    }
  }

  provenanceLines.push(
    '',
    '> *Lưu ý khoa học:* Các phép tính trên được thực hiện bằng mã xác định trên dữ liệu lịch sử đã lưu. Tần suất hoặc kết quả kiểm định trong quá khứ không tạo ra lợi thế dự đoán cho các kỳ mở thưởng tiếp theo.',
  );

  const cleanBody = params.rawReportText.trim();
  const groundedReportMarkdown = `${cleanBody}\n${provenanceLines.join('\n')}`;

  return {
    passed: succeededTools.length > 0,
    warnings,
    groundedReportMarkdown,
  };
}
