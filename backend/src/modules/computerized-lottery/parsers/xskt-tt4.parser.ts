import { createHash } from 'crypto';

export interface ParsedTt4Draw {
  drawDate: string; // YYYY-MM-DD
  part1: string; // 4 chữ số (0000-9999)
  fullCode: string; // 0000-9999
  rawPayload: Record<string, unknown>;
  payloadHash: string;
}

/**
 * Parse HTML từ https://xskt.com.vn/xstt4 (hoặc /xstt4/30-ngay, /90-ngay, /200-ngay, /xstt4/ngay-D-M-YYYY).
 * Neo chặt vào <h2> để không bắt nhầm link điều hướng ngày.
 */
export function parseXsktTt4Html(
  html: string,
  referenceYear: number = new Date().getUTCFullYear(),
): ParsedTt4Draw[] {
  const results: ParsedTt4Draw[] = [];
  const seenDates = new Set<string>();

  const blockRegex =
    /<h2[^>]*>[\s\S]{0,200}?<a\s+href="\/xstt4\/ngay-(\d{1,2})-(\d{1,2})(?:-(\d{4}))?"[^>]*>[\s\S]{0,200}?<\/h2>[\s\S]{0,600}?<td[^>]*class="megaresult"[^>]*>\s*(\d{1,4})\s*<\/td>/gi;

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
      currentYear--;
    }
    lastMonth = month;

    const drawDate = `${currentYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (seenDates.has(drawDate)) continue;
    seenDates.add(drawDate);

    const code4 = match[4].trim().padStart(4, '0');

    results.push({
      drawDate,
      part1: code4,
      fullCode: code4,
      rawPayload: { drawDate, fullCode: code4, source: 'xskt.com.vn/xstt4' },
      payloadHash: createHash('sha256').update(`THAN_TAI_4|${drawDate}|${code4}`).digest('hex'),
    });
  }

  return results;
}
