import {
  extractNormalizedDigits,
  MODERN_27_PRIZE_RULES,
  PrizeCode,
} from '../../../common/domain/xsmb-prizes';
import { NormalizedDrawResultItem } from '../../data-quality/data-quality.validator';
import { inferXsmbStationCode, ParsedDrawRecord, sha256Hex } from './xsmb-csv.parser';

export const RSS_PARSER_VERSION = 'rss-xskt-v1.0.0';

const PRIZE_LABEL_MAP: Array<{ label: RegExp; code: PrizeCode; expectedDigits: number }> = [
  { label: /(?:ĐB|DB)\s*:/i, code: 'DB', expectedDigits: 5 },
  { label: /\b1\s*:/, code: 'G1', expectedDigits: 5 },
  { label: /\b2\s*:/, code: 'G2', expectedDigits: 5 },
  { label: /\b3\s*:/, code: 'G3', expectedDigits: 5 },
  { label: /\b4\s*:/, code: 'G4', expectedDigits: 4 },
  { label: /\b5\s*:/, code: 'G5', expectedDigits: 4 },
  { label: /\b6\s*:/, code: 'G6', expectedDigits: 3 },
  { label: /\b7\s*:/, code: 'G7', expectedDigits: 2 },
];

const RULE_BY_CODE = new Map(MODERN_27_PRIZE_RULES.map((r) => [r.code, r]));

function stripCdata(text: string): string {
  return text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim();
}

function extractTag(xmlBlock: string, tag: string): string {
  const match = xmlBlock.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return match ? stripCdata(match[1]) : '';
}

function parseDateFromTitle(title: string, pubDate: string): string | null {
  // Hỗ trợ dạng "NGÀY 04/12/2026" hoặc "NGÀY 04/12"
  const fullMatch = title.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (fullMatch) {
    const [, d, m, y] = fullMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  const shortMatch = title.match(/(\d{1,2})\/(\d{1,2})/);
  if (shortMatch) {
    const [, d, m] = shortMatch;
    const parsedPub = pubDate ? new Date(pubDate) : new Date();
    const year = Number.isNaN(parsedPub.getTime())
      ? new Date().getUTCFullYear()
      : parsedPub.getUTCFullYear();
    return `${year}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  return null;
}

/**
 * Kiểm tra xem thời điểm hiện tại theo giờ Việt Nam (UTC+7) đã qua 19:00 chưa
 * (ADR-008: chỉ đồng bộ kết quả trong ngày sau 19:00 khi đã chốt giải ổn định).
 */
export function getVietnamDateTimeParts(now: Date = new Date()): {
  date: string;
  hour: number;
  minute: number;
} {
  const vnTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const date = vnTime.toISOString().slice(0, 10);
  return {
    date,
    hour: vnTime.getUTCHours(),
    minute: vnTime.getUTCMinutes(),
  };
}

export function isDrawDateEligibleForSync(drawDate: string, now: Date = new Date()): boolean {
  const vn = getVietnamDateTimeParts(now);
  if (drawDate < vn.date) return true;
  if (drawDate > vn.date) return false;
  return vn.hour >= 19;
}

/**
 * Parse RSS XML công khai từ xskt.com.vn (hoặc cấu trúc tương đương).
 */
export function parseXsktRssXml(xmlContent: string, feedUrl: string): ParsedDrawRecord[] {
  const itemMatches = xmlContent.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  const records: ParsedDrawRecord[] = [];

  for (const itemXml of itemMatches) {
    const title = extractTag(itemXml, 'title');
    const description = extractTag(itemXml, 'description')
      .replace(/<[^>]+>/g, '\n')
      .replace(/&nbsp;/gi, ' ');
    const link = extractTag(itemXml, 'link') || feedUrl;
    const pubDate = extractTag(itemXml, 'pubDate');

    const drawDate = parseDateFromTitle(title, pubDate);
    if (!drawDate) continue;

    // Tách theo từng nhãn giải: ĐB:, 1:, 2:, ..., 7:
    const positions: Array<{ index: number; end: number; code: PrizeCode; expectedDigits: number }> =
      [];
    for (const entry of PRIZE_LABEL_MAP) {
      const m = entry.label.exec(description);
      if (m && m.index !== undefined) {
        positions.push({
          index: m.index,
          end: m.index + m[0].length,
          code: entry.code,
          expectedDigits: entry.expectedDigits,
        });
      }
    }
    positions.sort((a, b) => a.index - b.index);

    const results: NormalizedDrawResultItem[] = [];
    let paddedLeadingZeroCount = 0;

    for (let i = 0; i < positions.length; i++) {
      const cur = positions[i];
      const nextStart = i + 1 < positions.length ? positions[i + 1].index : description.length;
      const segment = description.slice(cur.end, nextStart);
      const numbers = segment.match(/\d+/g) ?? [];
      const rule = RULE_BY_CODE.get(cur.code);
      const maxCount = rule ? rule.expectedCount : numbers.length;

      numbers.slice(0, maxCount).forEach((rawNum, idx) => {
        let normalized = rawNum;
        if (rawNum.length < cur.expectedDigits) {
          normalized = rawNum.padStart(cur.expectedDigits, '0');
          paddedLeadingZeroCount++;
        }
        const extracted = extractNormalizedDigits(normalized);
        results.push({
          prizeCode: cur.code,
          sequenceNo: idx + 1,
          resultValue: normalized,
          digitLength: extracted.digitLength,
          last2Digits: extracted.last2Digits,
          last3Digits: extracted.last3Digits,
        });
      });
    }

    if (results.length > 0) {
      records.push({
        drawDate,
        stationCode: inferXsmbStationCode(drawDate),
        sourceReference: link,
        rawPayload: { title, description, link, pubDate },
        payloadHash: sha256Hex(`${drawDate}|${description.trim()}`),
        results,
        paddedLeadingZeroCount,
      });
    }
  }

  return records;
}
