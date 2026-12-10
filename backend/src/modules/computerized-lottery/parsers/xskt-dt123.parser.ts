import { createHash } from 'crypto';

export interface ParsedDt123Draw {
  drawDate: string; // YYYY-MM-DD
  part1: string; // 1 chữ số (0-9)
  part2: string; // 2 chữ số (00-99)
  part3: string; // 3 chữ số (000-999)
  fullCode: string; // X-YY-ZZZ
  rawPayload: Record<string, unknown>;
  payloadHash: string;
}

/**
 * Parse HTML từ https://xskt.com.vn/xsdt123 (hoặc /xsdt123/30-ngay, /90-ngay, /200-ngay).
 * Các kỳ được liệt kê giảm dần theo thời gian; tự động suy diễn năm khi chuyển giao tháng 1 -> tháng 12.
 */
export function parseXsktDt123Html(
  html: string,
  referenceYear: number = new Date().getUTCFullYear(),
): ParsedDt123Draw[] {
  const results: ParsedDt123Draw[] = [];
  const seenDates = new Set<string>();

  // Neo chặt vào thẻ <h2> để chỉ khớp đúng tiêu đề kỳ quay, không khớp nhầm link điều hướng ngày kế tiếp/trước đó
  const blockRegex =
    /<h2[^>]*>[\s\S]{0,200}?<a\s+href="\/xsdt123\/ngay-(\d{1,2})-(\d{1,2})(?:-(\d{4}))?"[^>]*>[\s\S]{0,200}?<\/h2>[\s\S]{0,600}?Bộ số thứ 1<\/td>\s*<td>\s*(\d{1,2})\s*<\/td>[\s\S]{0,120}?Bộ số thứ 2<\/td>\s*<td>\s*(\d{1,2})\s*<\/td>[\s\S]{0,120}?Bộ số thứ 3<\/td>\s*<td>\s*(\d{1,3})\s*<\/td>/gi;

  let currentYear = referenceYear;
  let lastMonth: number | null = null;

  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(html)) !== null) {
    const day = Number(match[1]);
    const month = Number(match[2]);
    const explicitYear = match[3] ? Number(match[3]) : null;

    if (explicitYear) {
      currentYear = explicitYear;
    } else if (lastMonth !== null && month > lastMonth + 1) {
      // Đang duyệt ngược từ tháng 1 sang tháng 12 của năm trước
      currentYear--;
    }
    lastMonth = month;

    const drawDate = `${currentYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (seenDates.has(drawDate)) continue;
    seenDates.add(drawDate);

    const part1 = match[4].trim().slice(-1).padStart(1, '0');
    const part2 = match[5].trim().padStart(2, '0');
    const part3 = match[6].trim().padStart(3, '0');
    const fullCode = `${part1}-${part2}-${part3}`;

    results.push({
      drawDate,
      part1,
      part2,
      part3,
      fullCode,
      rawPayload: { drawDate, part1, part2, part3, source: 'xskt.com.vn/xsdt123' },
      payloadHash: createHash('sha256').update(`DIEN_TOAN_123|${drawDate}|${fullCode}`).digest('hex'),
    });
  }

  return results;
}
