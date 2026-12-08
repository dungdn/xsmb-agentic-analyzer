import { createHash } from 'crypto';
import { extractNormalizedDigits, PrizeCode } from '../../../common/domain/xsmb-prizes';
import { NormalizedDrawResultItem } from '../../data-quality/data-quality.validator';

export const CSV_PARSER_VERSION = 'csv-khiemdoan-v1.0.0';

interface CsvColumnMapping {
  column: string;
  prizeCode: PrizeCode;
  sequenceNo: number;
  expectedDigits: number;
}

const CSV_COLUMN_MAP: readonly CsvColumnMapping[] = [
  { column: 'special', prizeCode: 'DB', sequenceNo: 1, expectedDigits: 5 },
  { column: 'prize1', prizeCode: 'G1', sequenceNo: 1, expectedDigits: 5 },
  { column: 'prize2_1', prizeCode: 'G2', sequenceNo: 1, expectedDigits: 5 },
  { column: 'prize2_2', prizeCode: 'G2', sequenceNo: 2, expectedDigits: 5 },
  { column: 'prize3_1', prizeCode: 'G3', sequenceNo: 1, expectedDigits: 5 },
  { column: 'prize3_2', prizeCode: 'G3', sequenceNo: 2, expectedDigits: 5 },
  { column: 'prize3_3', prizeCode: 'G3', sequenceNo: 3, expectedDigits: 5 },
  { column: 'prize3_4', prizeCode: 'G3', sequenceNo: 4, expectedDigits: 5 },
  { column: 'prize3_5', prizeCode: 'G3', sequenceNo: 5, expectedDigits: 5 },
  { column: 'prize3_6', prizeCode: 'G3', sequenceNo: 6, expectedDigits: 5 },
  { column: 'prize4_1', prizeCode: 'G4', sequenceNo: 1, expectedDigits: 4 },
  { column: 'prize4_2', prizeCode: 'G4', sequenceNo: 2, expectedDigits: 4 },
  { column: 'prize4_3', prizeCode: 'G4', sequenceNo: 3, expectedDigits: 4 },
  { column: 'prize4_4', prizeCode: 'G4', sequenceNo: 4, expectedDigits: 4 },
  { column: 'prize5_1', prizeCode: 'G5', sequenceNo: 1, expectedDigits: 4 },
  { column: 'prize5_2', prizeCode: 'G5', sequenceNo: 2, expectedDigits: 4 },
  { column: 'prize5_3', prizeCode: 'G5', sequenceNo: 3, expectedDigits: 4 },
  { column: 'prize5_4', prizeCode: 'G5', sequenceNo: 4, expectedDigits: 4 },
  { column: 'prize5_5', prizeCode: 'G5', sequenceNo: 5, expectedDigits: 4 },
  { column: 'prize5_6', prizeCode: 'G5', sequenceNo: 6, expectedDigits: 4 },
  { column: 'prize6_1', prizeCode: 'G6', sequenceNo: 1, expectedDigits: 3 },
  { column: 'prize6_2', prizeCode: 'G6', sequenceNo: 2, expectedDigits: 3 },
  { column: 'prize6_3', prizeCode: 'G6', sequenceNo: 3, expectedDigits: 3 },
  { column: 'prize7_1', prizeCode: 'G7', sequenceNo: 1, expectedDigits: 2 },
  { column: 'prize7_2', prizeCode: 'G7', sequenceNo: 2, expectedDigits: 2 },
  { column: 'prize7_3', prizeCode: 'G7', sequenceNo: 3, expectedDigits: 2 },
  { column: 'prize7_4', prizeCode: 'G7', sequenceNo: 4, expectedDigits: 2 },
];

export interface ParsedDrawRecord {
  drawDate: string;
  stationCode: string;
  sourceReference: string;
  rawPayload: Record<string, unknown>;
  payloadHash: string;
  results: NormalizedDrawResultItem[];
  paddedLeadingZeroCount: number;
}

/**
 * Xác định đài mở thưởng luân phiên theo ngày trong tuần của XSMB.
 * 0=CN (Thái Bình), 1=T2 (Hà Nội), 2=T3 (Quảng Ninh), 3=T4 (Bắc Ninh),
 * 4=T5 (Hà Nội), 5=T6 (Hải Phòng), 6=T7 (Nam Định).
 */
export function inferXsmbStationCode(drawDate: string): string {
  const day = new Date(`${drawDate}T00:00:00.000Z`).getUTCDay();
  const map: Record<number, string> = {
    0: 'THAIBINH',
    1: 'HANOI',
    2: 'QUANGNINH',
    3: 'BACNINH',
    4: 'HANOI',
    5: 'HAIPHONG',
    6: 'NAMDINH',
  };
  return map[day] ?? 'HANOI';
}

export function sha256Hex(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

export function parseXsmbCsvContent(csvContent: string, sourceReference: string): ParsedDrawRecord[] {
  const lines = csvContent.trim().split(/\r?\n/);
  if (lines.length < 2) {
    return [];
  }

  const headers = lines[0].split(',').map((h) => h.trim());
  const headerIndex = new Map<string, number>();
  headers.forEach((h, idx) => headerIndex.set(h, idx));

  const dateIdx = headerIndex.get('date');
  if (dateIdx === undefined) {
    throw new Error('CSV thiếu cột bắt buộc "date"');
  }

  const records: ParsedDrawRecord[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const cols = line.split(',').map((c) => c.trim());
    const drawDate = cols[dateIdx];
    const rawPayload: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rawPayload[h] = cols[idx] ?? '';
    });

    let paddedLeadingZeroCount = 0;
    const results: NormalizedDrawResultItem[] = [];

    for (const mapping of CSV_COLUMN_MAP) {
      const colIdx = headerIndex.get(mapping.column);
      if (colIdx === undefined) continue;
      const rawVal = cols[colIdx] ?? '';
      if (!/^\d+$/.test(rawVal)) {
        results.push({
          prizeCode: mapping.prizeCode,
          sequenceNo: mapping.sequenceNo,
          resultValue: rawVal,
          digitLength: rawVal.length,
          last2Digits: rawVal.slice(-2).padStart(2, '0'),
          last3Digits: rawVal.length >= 3 ? rawVal.slice(-3) : null,
        });
        continue;
      }

      let normalizedValue = rawVal;
      if (rawVal.length < mapping.expectedDigits) {
        normalizedValue = rawVal.padStart(mapping.expectedDigits, '0');
        paddedLeadingZeroCount++;
      }

      const extracted = extractNormalizedDigits(normalizedValue);
      results.push({
        prizeCode: mapping.prizeCode,
        sequenceNo: mapping.sequenceNo,
        resultValue: normalizedValue,
        digitLength: extracted.digitLength,
        last2Digits: extracted.last2Digits,
        last3Digits: extracted.last3Digits,
      });
    }

    records.push({
      drawDate,
      stationCode: inferXsmbStationCode(drawDate),
      sourceReference,
      rawPayload,
      payloadHash: sha256Hex(line),
      results,
      paddedLeadingZeroCount,
    });
  }

  return records;
}
