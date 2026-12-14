import {
  dedupeSorted,
  DrawSnapshotForRules,
  getPrizeValue,
  getUtcDayOfWeek,
  HeuristicRuleMeta,
  RuleSignal,
} from './heuristic.types';
import { pascalFromDraw } from './pascal.rule';

export const DE_3_CANG_RULES_META: HeuristicRuleMeta[] = [
  {
    id: 'de_3cang_ghep_thu',
    name: 'Đề 3 Càng — Ghép Càng theo Thứ trong tuần',
    category: 'DE_3_CANG',
    defaultFrameDays: 1,
    description:
      'Phương pháp kinh điển: lấy chữ số Thứ của ngày mở thưởng tiếp theo (T2=2..T7=7, CN=8/0) làm càng hàng trăm ghép với top Đề 2 số.',
  },
  {
    id: 'de_3cang_ghep_tong_de',
    name: 'Đề 3 Càng — Ghép Càng theo Tổng Đề & Bóng Dương',
    category: 'DE_3_CANG',
    defaultFrameDays: 1,
    description:
      'Lấy tổng 2 số cuối GĐB hôm trước (mod 10) và bóng dương (+5 mod 10) làm càng hàng trăm ghép với top Đề 2 số.',
  },
  {
    id: 'de_3cang_ghep_gdb_g1',
    name: 'Đề 3 Càng — Ghép Càng từ Số giữa GĐB & Đầu Giải 1',
    category: 'DE_3_CANG',
    defaultFrameDays: 1,
    description:
      'Trích chữ số chính giữa GĐB và chữ số đầu Giải 1 kỳ trước làm tập càng hàng trăm ghép với top Đề 2 số.',
  },
  {
    id: 'de_3cang_ghep_g7',
    name: 'Đề 3 Càng — Ghép Càng từ Đầu G7.1 & Đuôi G7.4',
    category: 'DE_3_CANG',
    defaultFrameDays: 1,
    description:
      'Trích chữ số đầu Giải 7.1 và chữ số cuối Giải 7.4 kỳ trước làm tập càng hàng trăm ghép với top Đề 2 số.',
  },
  {
    id: 'de_3cang_pascal',
    name: 'Đề 3 Càng — Càng từ hàng 3 số của tam giác Pascal (GĐB + G1)',
    category: 'DE_3_CANG',
    defaultFrameDays: 1,
    description:
      'Lấy các chữ số của hàng 3 chữ số kề cuối trong tam giác Pascal (GĐB + G1) làm tập càng ghép với top Đề 2 số.',
  },
];

function combineCangWithDe(cangDigits: string[], topDe2Digits: string[]): string[] {
  const out: string[] = [];
  for (const c of dedupeSorted(cangDigits)) {
    for (const de of topDe2Digits) {
      out.push(`${c}${de}`);
    }
  }
  return dedupeSorted(out);
}

/**
 * Chạy 4 phương pháp ghép Đề 3 càng dựa trên kỳ quay mới nhất và danh sách top ứng viên Đề 2 số (mặc định tối đa 6 số).
 */
export function evaluateDe3CangRules(
  latestDraw: DrawSnapshotForRules,
  topDe2Digits: string[],
): RuleSignal[] {
  const baseDe = topDe2Digits.slice(0, 6);
  if (baseDe.length === 0) return [];

  const signals: RuleSignal[] = [];
  const db = getPrizeValue(latestDraw, 'DB');
  const g1 = getPrizeValue(latestDraw, 'G1');
  const g71 = getPrizeValue(latestDraw, 'G7', 1);
  const g74 = getPrizeValue(latestDraw, 'G7', 4);

  // 1. Ghép Càng theo Thứ của ngày tiếp theo
  const currentDow = getUtcDayOfWeek(latestDraw.drawDate);
  const nextDow = (currentDow + 1) % 7; // 0=CN, 1=T2..6=T7
  const thuCangs = nextDow === 0 ? ['0', '8'] : [String(nextDow + 1)];
  signals.push({
    ruleId: 'de_3cang_ghep_thu',
    ruleName: DE_3_CANG_RULES_META[0].name,
    category: 'DE_3_CANG',
    triggered: true,
    frameDays: 1,
    cangDigits: thuCangs,
    candidates: combineCangWithDe(thuCangs, baseDe),
    evidence: `Kỳ kế tiếp là ${nextDow === 0 ? 'Chủ Nhật' : `Thứ ${nextDow + 1}`} → Càng [${thuCangs.join(', ')}] ghép với top Đề [${baseDe.join(', ')}].`,
  });

  // 2. Ghép Càng theo Tổng Đề hôm trước + Bóng Dương
  if (db && db.length === 5) {
    const last2 = db.slice(-2);
    const sumMod = (Number(last2[0]) + Number(last2[1])) % 10;
    const bongDuong = (sumMod + 5) % 10;
    const cangs = dedupeSorted([String(sumMod), String(bongDuong)]);
    signals.push({
      ruleId: 'de_3cang_ghep_tong_de',
      ruleName: DE_3_CANG_RULES_META[1].name,
      category: 'DE_3_CANG',
      triggered: true,
      frameDays: 1,
      cangDigits: cangs,
      candidates: combineCangWithDe(cangs, baseDe),
      evidence: `Đề kỳ trước = ${last2} → tổng = ${sumMod}, bóng dương = ${bongDuong} → Càng [${cangs.join(', ')}] ghép top Đề.`,
    });
  }

  // 3. Ghép Càng từ Số giữa GĐB & Đầu Giải 1
  if (db && db.length === 5 && g1 && g1.length === 5) {
    const cangs = dedupeSorted([db[2], g1[0]]);
    signals.push({
      ruleId: 'de_3cang_ghep_gdb_g1',
      ruleName: DE_3_CANG_RULES_META[2].name,
      category: 'DE_3_CANG',
      triggered: true,
      frameDays: 1,
      cangDigits: cangs,
      candidates: combineCangWithDe(cangs, baseDe),
      evidence: `Số giữa GĐB (${db}) = ${db[2]} & đầu G1 (${g1}) = ${g1[0]} → Càng [${cangs.join(', ')}] ghép top Đề.`,
    });
  }

  // 4. Ghép Càng từ Đầu G7.1 & Đuôi G7.4
  if (g71 && g71.length === 2 && g74 && g74.length === 2) {
    const cangs = dedupeSorted([g71[0], g74[1]]);
    signals.push({
      ruleId: 'de_3cang_ghep_g7',
      ruleName: DE_3_CANG_RULES_META[3].name,
      category: 'DE_3_CANG',
      triggered: true,
      frameDays: 1,
      cangDigits: cangs,
      candidates: combineCangWithDe(cangs, baseDe),
      evidence: `Đầu G7.1 (${g71}) = ${g71[0]} & đuôi G7.4 (${g74}) = ${g74[1]} → Càng [${cangs.join(', ')}] ghép top Đề.`,
    });
  }

  // 5. Càng từ hàng 3 chữ số của tam giác Pascal (GĐB + G1)
  const pascal = pascalFromDraw(latestDraw, 'DB_G1');
  if (pascal) {
    const cangs = dedupeSorted(pascal.threeDigits.split(''));
    signals.push({
      ruleId: 'de_3cang_pascal',
      ruleName: DE_3_CANG_RULES_META[4].name,
      category: 'DE_3_CANG',
      triggered: true,
      frameDays: 1,
      cangDigits: cangs,
      candidates: combineCangWithDe(cangs, baseDe),
      evidence: `Pascal GĐB+G1: ${pascal.rows.join(' → ')} → hàng 3 số ${pascal.threeDigits} → Càng [${cangs.join(', ')}] ghép top Đề.`,
    });
  }

  return signals;
}
