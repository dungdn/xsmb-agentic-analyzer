import {
  dedupeSorted,
  DrawSnapshotForRules,
  getPrizeGroup,
  getPrizeValue,
  getReversePair,
  HeuristicRuleMeta,
  RuleSignal,
} from './heuristic.types';
import { pascalFromDraw } from './pascal.rule';

export const LO_RULES_META: HeuristicRuleMeta[] = [
  {
    id: 'lo_roi_tu_de',
    name: 'Cầu Lô Rơi từ Giải Đặc Biệt',
    category: 'LO',
    defaultFrameDays: 2,
    description: 'Lấy 2 số cuối của GĐB kỳ trước (kèm số lộn) làm cặp lô tham khảo cho kỳ kế tiếp.',
  },
  // Tạm ẩn thử nghiệm theo yêu cầu người dùng (có thể mở lại bất cứ lúc nào):
  // {
  //   id: 'lo_roi_tu_lo',
  //   name: 'Cầu Lô Rơi từ Lô (trùng vị trí 2 kỳ liên tiếp)',
  //   category: 'LO',
  //   defaultFrameDays: 1,
  //   description: 'Phát hiện 2 số cuối xuất hiện lặp lại ở đúng cùng một vị trí giải trong 2 kỳ liên tiếp.',
  // },
  {
    id: 'lo_qua_tram',
    name: 'Cầu Lô Quả Trám (G3 / G4 / G5)',
    category: 'LO',
    defaultFrameDays: 2,
    description: 'Quét 3 giải liền kề cùng hạng tạo mẫu hình quả trám B / A-B-A / B → chốt cặp BA - AB.',
  },
  {
    id: 'lo_kep_g4_g5',
    name: 'Cầu Lô Kẹp (Giải 4 & Giải 5 dạng A-XY-A)',
    category: 'LO',
    defaultFrameDays: 2,
    description: 'Tìm cặp số XY nằm kẹp giữa 2 chữ số giống nhau ở giải 4 chữ số (G4, G5) → cặp XY - YX.',
  },
  {
    id: 'lo_g7_dau_duoi',
    name: 'Cầu ghép Đầu G7.1 – Đuôi G7.4',
    category: 'LO',
    defaultFrameDays: 2,
    description: 'Ghép chữ số đầu tiên của Giải 7.1 với chữ số cuối cùng của Giải 7.4 (kèm số lộn).',
  },
  {
    id: 'lo_tam_giac',
    name: 'Cầu Hình Tam Giác (Số giữa GĐB + Đầu/Cuối G1)',
    category: 'LO',
    defaultFrameDays: 2,
    description: 'Kết hợp chữ số giữa GĐB (X) với chữ số đầu (Y) và cuối (Z) Giải Nhất → cặp XY-YX & XZ-ZX.',
  },
  {
    id: 'lo_bac_nho_cap',
    name: 'Bạc Nhớ theo Cặp Lô kỳ trước',
    category: 'LO',
    defaultFrameDays: 1,
    description: 'Áp dụng bảng tra cứu Bạc Nhớ dân gian theo các cặp lô đặc trưng xuất hiện ở kỳ trước.',
  },
  {
    id: 'lo_bac_nho_dau_cam',
    name: 'Bạc Nhớ theo Đầu Lô Câm (0–9)',
    category: 'LO',
    defaultFrameDays: 1,
    description: 'Phát hiện đầu số (0–9) không xuất hiện trong 27 giải kỳ trước → gợi ý bộ số trả lại theo Bạc Nhớ.',
  },
  {
    id: 'lo_gdb_kep_ghep',
    name: 'Ghép Lô từ GĐB xuất hiện Kép (Đuôi / Đầu / Giữa)',
    category: 'LO',
    defaultFrameDays: 2,
    description:
      'Khi GĐB có 2 chữ số liền nhau giống nhau (kép): nếu kép ở đuôi (ABCXX) ghép AB-BA, AX-XA & BX-XB; nếu kép ở đầu/giữa (XXCDE) ghép DE-ED & X-E.',
  },
  {
    id: 'lo_gdb_kep_roi_bong',
    name: 'Lô Rơi Kép Đuôi GĐB & Bóng Âm/Dương',
    category: 'LO',
    defaultFrameDays: 2,
    description:
      'Khi Đề (2 số cuối GĐB) về kép bằng XX → gợi ý chính con XX cùng kép bóng dương (0-5,1-6,2-7,3-8,4-9) và bóng âm (1-4,2-9,3-6,5-8,0-7).',
  },
  {
    id: 'lo_pascal_db_g1',
    name: 'Cầu Pascal (GĐB + G1) → cặp Lô',
    category: 'LO',
    defaultFrameDays: 2,
    description:
      'Nối 5 số GĐB + 5 số G1, cộng 2 số liền kề (lấy hàng đơn vị) tới khi còn 2 số AB → cặp lô AB - BA.',
  },
  {
    id: 'lo_pascal_g1_db',
    name: 'Cầu Pascal đảo (G1 + GĐB) → cặp Lô',
    category: 'LO',
    defaultFrameDays: 2,
    description: 'Biến thể Pascal với dãy đầu vào G1 trước, GĐB sau → cặp lô AB - BA.',
  },
];

const BONG_AM_MAP: Record<string, string> = {
  '0': '7',
  '7': '0',
  '1': '4',
  '4': '1',
  '2': '9',
  '9': '2',
  '3': '6',
  '6': '3',
  '5': '8',
  '8': '5',
};

function getBongDuongDigit(d: string): string {
  return String((Number(d) + 5) % 10);
}

function getBongAmDigit(d: string): string {
  return BONG_AM_MAP[d] ?? d;
}

const BAC_NHO_CAP_TABLE: Array<{ triggers: string[]; suggests: string[] }> = [
  { triggers: ['01', '10'], suggests: ['06', '60', '89', '98'] },
  { triggers: ['24', '42'], suggests: ['27', '72'] },
  { triggers: ['27', '72'], suggests: ['78', '87'] },
  { triggers: ['38', '83'], suggests: ['67', '76'] },
  { triggers: ['45', '54'], suggests: ['56', '65', '59', '95'] },
  { triggers: ['56', '65'], suggests: ['59', '95'] },
  { triggers: ['68', '86'], suggests: ['68', '86'] },
  { triggers: ['79', '97'], suggests: ['37', '73'] },
];

const BAC_NHO_DAU_CAM_TABLE: Record<string, string[]> = {
  '0': ['04', '06', '09'],
  '1': ['16', '17'],
  '2': ['21', '25', '29'],
  '3': ['30', '36', '39'],
  '4': ['40', '44', '45'],
  '5': ['54', '59'],
  '6': ['61', '63'],
  '7': ['70', '71', '75'],
  '8': ['80', '82', '89'],
  '9': ['92', '95'],
};

function getLoRuleName(id: string): string {
  return LO_RULES_META.find((r) => r.id === id)?.name ?? id;
}

/**
 * Chạy các quy tắc cầu Lô 2 số (recentDraws sắp xếp tăng dần; phần tử cuối là asOfDate).
 */
export function evaluateLoRules(recentDraws: DrawSnapshotForRules[]): RuleSignal[] {
  if (recentDraws.length === 0) return [];
  const latest = recentDraws[recentDraws.length - 1];
  // const prev = recentDraws.length >= 2 ? recentDraws[recentDraws.length - 2] : null;
  const signals: RuleSignal[] = [];

  // 1. Lô rơi từ Đề
  const dbVal = getPrizeValue(latest, 'DB');
  if (dbVal && dbVal.length >= 2) {
    const de2 = dbVal.slice(-2);
    const pair = getReversePair(de2);
    signals.push({
      ruleId: 'lo_roi_tu_de',
      ruleName: getLoRuleName('lo_roi_tu_de'),
      category: 'LO',
      triggered: true,
      frameDays: 2,
      candidates: pair,
      evidence: `GĐB (${latest.drawDate}) = ${dbVal} (đuôi ${de2}) → Cặp lô rơi: ${pair.join(' - ')}.`,
    });
  }

  // 2. Lô rơi từ Lô (cùng vị trí 2 kỳ liên tiếp — tạm ẩn để thử nghiệm A/B)
  /*
  if (prev) {
    const prevMap = new Map(
      prev.results.map((r) => [`${r.prizeCode}:${r.sequenceNo}`, r.last2Digits]),
    );
    const repeated: string[] = [];
    const positions: string[] = [];
    for (const r of latest.results) {
      const key = `${r.prizeCode}:${r.sequenceNo}`;
      if (prevMap.get(key) === r.last2Digits) {
        repeated.push(...getReversePair(r.last2Digits));
        positions.push(`${key}=${r.last2Digits}`);
      }
    }
    if (repeated.length > 0) {
      signals.push({
        ruleId: 'lo_roi_tu_lo',
        ruleName: getLoRuleName('lo_roi_tu_lo'),
        category: 'LO',
        triggered: true,
        frameDays: 1,
        candidates: dedupeSorted(repeated),
        evidence: `Lặp cùng vị trí 2 kỳ liên tiếp (${prev.drawDate} & ${latest.drawDate}): ${positions.join(', ')}.`,
      });
    }
  }
  */

  // 3. Cầu Lô Quả Trám (quét 3 giải liên tiếp ở G3, G4, G5)
  const quaTramCandidates: string[] = [];
  const quaTramNotes: string[] = [];
  for (const tier of ['G3', 'G4', 'G5']) {
    const vals = getPrizeGroup(latest, tier);
    for (let i = 0; i <= vals.length - 3; i++) {
      const r1 = vals[i];
      const r2 = vals[i + 1];
      const r3 = vals[i + 2];
      if (r1.length !== r2.length || r2.length !== r3.length || r1.length < 3) continue;
      for (let col = 1; col <= r1.length - 2; col++) {
        const bTop = r1[col];
        const bMid = r2[col];
        const bBot = r3[col];
        const aLeft = r2[col - 1];
        const aRight = r2[col + 1];
        if (bTop === bMid && bMid === bBot && aLeft === aRight && aLeft !== bMid) {
          const pair = getReversePair(`${bMid}${aLeft}`);
          quaTramCandidates.push(...pair);
          quaTramNotes.push(`${tier}.${i + 1}-${i + 3} (${r1}/${r2}/${r3}) → A=${aLeft}, B=${bMid}`);
        }
      }
    }
  }
  if (quaTramCandidates.length > 0) {
    signals.push({
      ruleId: 'lo_qua_tram',
      ruleName: getLoRuleName('lo_qua_tram'),
      category: 'LO',
      triggered: true,
      frameDays: 2,
      candidates: dedupeSorted(quaTramCandidates),
      evidence: `Phát hiện Cầu Quả Trám hiếm gặp: ${quaTramNotes.join('; ')}.`,
    });
  }

  // 4. Bắt Lô Kẹp (Giải 4 & Giải 5 dạng A-XY-A)
  const loKepCandidates: string[] = [];
  const loKepNotes: string[] = [];
  for (const tier of ['G4', 'G5']) {
    const vals = getPrizeGroup(latest, tier);
    vals.forEach((v, idx) => {
      if (v.length === 4 && v[0] === v[3] && v[1] !== v[0] && v[2] !== v[0]) {
        const xy = v.slice(1, 3);
        loKepCandidates.push(...getReversePair(xy));
        loKepNotes.push(`${tier}.${idx + 1}=${v} (${xy})`);
      }
    });
  }
  if (loKepCandidates.length > 0) {
    signals.push({
      ruleId: 'lo_kep_g4_g5',
      ruleName: getLoRuleName('lo_kep_g4_g5'),
      category: 'LO',
      triggered: true,
      frameDays: 2,
      candidates: dedupeSorted(loKepCandidates),
      evidence: `Lô kẹp dạng A-XY-A tại ${loKepNotes.join(', ')}.`,
    });
  }

  // 5. Soi cầu Giải 7 (đầu G7.1 ghép đuôi G7.4)
  const g71 = getPrizeValue(latest, 'G7', 1);
  const g74 = getPrizeValue(latest, 'G7', 4);
  if (g71 && g71.length === 2 && g74 && g74.length === 2) {
    const pair = getReversePair(`${g71[0]}${g74[1]}`);
    signals.push({
      ruleId: 'lo_g7_dau_duoi',
      ruleName: getLoRuleName('lo_g7_dau_duoi'),
      category: 'LO',
      triggered: true,
      frameDays: 2,
      candidates: pair,
      evidence: `G7.1 = ${g71} (đầu ${g71[0]}) + G7.4 = ${g74} (đuôi ${g74[1]}) → Cặp ${pair.join(' - ')}.`,
    });
  }

  // 6. Hình Tam Giác (số giữa GĐB + đầu & cuối G1)
  const g1Val = getPrizeValue(latest, 'G1');
  if (dbVal && dbVal.length === 5 && g1Val && g1Val.length === 5) {
    const x = dbVal[2];
    const y = g1Val[0];
    const z = g1Val[4];
    const candidates = dedupeSorted([...getReversePair(`${x}${y}`), ...getReversePair(`${x}${z}`)]);
    signals.push({
      ruleId: 'lo_tam_giac',
      ruleName: getLoRuleName('lo_tam_giac'),
      category: 'LO',
      triggered: true,
      frameDays: 2,
      candidates,
      evidence: `Giữa GĐB (${dbVal})=${x}, đầu/cuối G1 (${g1Val})=${y}/${z} → ${candidates.join(', ')}.`,
    });
  }

  // 7. Bạc Nhớ theo cặp lô hôm trước
  const latestLast2Set = new Set(latest.results.map((r) => r.last2Digits));
  const bacNhoCapCandidates: string[] = [];
  const bacNhoCapNotes: string[] = [];
  for (const row of BAC_NHO_CAP_TABLE) {
    const hit = row.triggers.filter((t) => latestLast2Set.has(t));
    if (hit.length > 0) {
      bacNhoCapCandidates.push(...row.suggests);
      bacNhoCapNotes.push(`về ${hit.join('/')} → ${row.suggests.join(',')}`);
    }
  }
  if (bacNhoCapCandidates.length > 0) {
    signals.push({
      ruleId: 'lo_bac_nho_cap',
      ruleName: getLoRuleName('lo_bac_nho_cap'),
      category: 'LO',
      triggered: true,
      frameDays: 1,
      candidates: dedupeSorted(bacNhoCapCandidates),
      evidence: `Bạc nhớ cặp kích hoạt: ${bacNhoCapNotes.slice(0, 4).join('; ')}.`,
    });
  }

  // 8. Bạc Nhớ theo Đầu Lô Câm (0-9)
  const presentHeads = new Set(latest.results.map((r) => r.last2Digits[0]));
  const mutedHeads: string[] = [];
  const camCandidates: string[] = [];
  for (let d = 0; d <= 9; d++) {
    const head = String(d);
    if (!presentHeads.has(head)) {
      mutedHeads.push(head);
      camCandidates.push(...(BAC_NHO_DAU_CAM_TABLE[head] ?? []));
    }
  }
  if (mutedHeads.length > 0) {
    signals.push({
      ruleId: 'lo_bac_nho_dau_cam',
      ruleName: getLoRuleName('lo_bac_nho_dau_cam'),
      category: 'LO',
      triggered: true,
      frameDays: 1,
      candidates: dedupeSorted(camCandidates),
      evidence: `Đầu câm kỳ ${latest.drawDate}: [${mutedHeads.join(', ')}] → Gợi ý Bạc Nhớ: ${dedupeSorted(camCandidates).join(', ')}.`,
    });
  }

  // 9. Ghép Lô từ GĐB xuất hiện Kép (ở đuôi ABCXX hoặc đầu/giữa XXCDE)
  if (dbVal && dbVal.length === 5) {
    const isTailKep = dbVal[3] === dbVal[4];
    const isHeadOrMidKep = dbVal[0] === dbVal[1] || dbVal[1] === dbVal[2] || dbVal[2] === dbVal[3];

    if (isTailKep) {
      const kepDigit = dbVal[3];
      const candidates = dedupeSorted([
        ...getReversePair(`${dbVal[0]}${dbVal[1]}`),
        ...getReversePair(`${dbVal[0]}${kepDigit}`),
        ...getReversePair(`${dbVal[1]}${kepDigit}`),
      ]);
      signals.push({
        ruleId: 'lo_gdb_kep_ghep',
        ruleName: getLoRuleName('lo_gdb_kep_ghep'),
        category: 'LO',
        triggered: true,
        frameDays: 2,
        candidates,
        evidence: `GĐB (${latest.drawDate}) = ${dbVal} về kép đuôi "${kepDigit}${kepDigit}" → ghép 2 số đầu & số kép: ${candidates.join(', ')}.`,
      });
    } else if (isHeadOrMidKep) {
      const candidates = dedupeSorted([
        ...getReversePair(`${dbVal[3]}${dbVal[4]}`),
        ...getReversePair(`${dbVal[0]}${dbVal[4]}`),
      ]);
      signals.push({
        ruleId: 'lo_gdb_kep_ghep',
        ruleName: getLoRuleName('lo_gdb_kep_ghep'),
        category: 'LO',
        triggered: true,
        frameDays: 2,
        candidates,
        evidence: `GĐB (${latest.drawDate}) = ${dbVal} xuất hiện kép ở đầu/giữa → ghép 2 số cuối & đầu-cuối: ${candidates.join(', ')}.`,
      });
    }

    // 10. Lô rơi từ Kép Đuôi GĐB & Bóng Âm/Dương
    if (isTailKep) {
      const x = dbVal[3];
      const bd = getBongDuongDigit(x);
      const ba = getBongAmDigit(x);
      const candidates = dedupeSorted([`${x}${x}`, `${bd}${bd}`, `${ba}${ba}`]);
      signals.push({
        ruleId: 'lo_gdb_kep_roi_bong',
        ruleName: getLoRuleName('lo_gdb_kep_roi_bong'),
        category: 'LO',
        triggered: true,
        frameDays: 2,
        candidates,
        evidence: `Đề (${latest.drawDate}) về kép bằng "${x}${x}" → Lô rơi kép & bóng dương (${bd}${bd}) / bóng âm (${ba}${ba}): ${candidates.join(', ')}.`,
      });
    }
  }

  // 11 & 12. Cầu Pascal (GĐB + G1 / G1 + GĐB)
  for (const [ruleId, order] of [
    ['lo_pascal_db_g1', 'DB_G1'],
    ['lo_pascal_g1_db', 'G1_DB'],
  ] as const) {
    const pascal = pascalFromDraw(latest, order);
    if (!pascal) continue;
    const candidates = getReversePair(pascal.pair);
    signals.push({
      ruleId,
      ruleName: getLoRuleName(ruleId),
      category: 'LO',
      triggered: true,
      frameDays: 2,
      candidates,
      evidence: `Pascal ${order === 'DB_G1' ? 'GĐB+G1' : 'G1+GĐB'} (${latest.drawDate}): ${pascal.rows.join(' → ')} → ${candidates.join(' - ')}.`,
    });
  }

  return signals;
}
