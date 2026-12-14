import {
  dedupeSorted,
  DrawSnapshotForRules,
  getPrizeValue,
  getUtcDayOfWeek,
  HeuristicRuleMeta,
  RuleSignal,
} from './heuristic.types';
import { pascalFromDraw } from './pascal.rule';

export const DE_RULES_META: HeuristicRuleMeta[] = [
  {
    id: 'de_cham_thu4',
    name: 'Chạm Đề từ số giữa GĐB ngày Thứ 4',
    category: 'DE',
    defaultFrameDays: 3,
    description:
      'Lấy chữ số hàng trăm (chính giữa) của GĐB ngày Thứ 4 gần nhất để tạo dàn chạm 19 số nuôi đến hết Chủ Nhật.',
  },
  {
    id: 'de_tong_thu2',
    name: 'Tổng Đề từ chữ số đầu GĐB ngày Thứ 2',
    category: 'DE',
    defaultFrameDays: 3,
    description:
      'Lấy chữ số đầu tiên của GĐB ngày Thứ 2 gần nhất làm Tổng Đề (10 số) nuôi trong tuần.',
  },
  {
    id: 'de_cham_cn_sum',
    name: 'Chạm Đề từ tổng 5 chữ số GĐB Chủ Nhật',
    category: 'DE',
    defaultFrameDays: 3,
    description:
      'Cộng 5 chữ số của GĐB ngày Chủ Nhật gần nhất, lấy chữ số hàng đơn vị làm chạm đề 19 số cho tuần mới.',
  },
  {
    id: 'de_kep_bang',
    name: 'Cầu Đề Kẹp → Dàn Kép Bằng',
    category: 'DE',
    defaultFrameDays: 3,
    description:
      'Khi GĐB xuất hiện cấu trúc kẹp (ABA, AAB hoặc BAA), kích hoạt tín hiệu dàn Đề Kép Bằng (00, 11, ..., 99).',
  },
  {
    id: 'de_gdb_kep_cham_ke',
    name: 'Chạm Đề từ số kề trước Kép Đuôi GĐB (ABCXX → chạm C)',
    category: 'DE',
    defaultFrameDays: 3,
    description:
      'Khi 2 số cuối GĐB về kép bằng (ABCXX), lấy chữ số hàng trăm C kề trước kép làm dàn chạm 19 số khung 3 ngày.',
  },
  {
    id: 'de_gdb_kep_cham_bong',
    name: 'Chạm Đề Kép & Bóng Dương khi Đề về Kép (XX → chạm X & bóng)',
    category: 'DE',
    defaultFrameDays: 3,
    description:
      'Khi Đề về kép bằng XX, lấy chính chữ số X và bóng dương (X+5 mod 10) làm dàn chạm 36 số khung 3 ngày.',
  },
  {
    id: 'de_pascal_db_g1',
    name: 'Cầu Pascal (GĐB + G1) → Đề AB - BA',
    category: 'DE',
    defaultFrameDays: 3,
    description:
      'Nối GĐB + G1, cộng 2 số liền kề (lấy hàng đơn vị) tới khi còn 2 số AB → Đề AB - BA khung 3 ngày.',
  },
];

function buildChamDan(digit: string): string[] {
  const out: string[] = [];
  for (let i = 0; i <= 9; i++) {
    out.push(`${digit}${i}`);
    out.push(`${i}${digit}`);
  }
  return dedupeSorted(out);
}

function buildTongDan(targetSum: number): string[] {
  const out: string[] = [];
  for (let a = 0; a <= 9; a++) {
    for (let b = 0; b <= 9; b++) {
      if ((a + b) % 10 === targetSum) {
        out.push(`${a}${b}`);
      }
    }
  }
  return dedupeSorted(out);
}

const KEP_BANG_DAN = ['00', '11', '22', '33', '44', '55', '66', '77', '88', '99'];

/**
 * Chạy toàn bộ 4 quy tắc cầu Đề 2 số dựa trên lịch sử gần nhất (recentDraws sắp xếp tăng dần, phần tử cuối là asOfDate).
 */
export function evaluateDeRules(recentDraws: DrawSnapshotForRules[]): RuleSignal[] {
  if (recentDraws.length === 0) return [];
  const latest = recentDraws[recentDraws.length - 1];
  const signals: RuleSignal[] = [];

  // 1. Chạm đề từ số giữa GĐB ngày Thứ 4 gần nhất (trong vòng 4 kỳ gần nhất, hiệu lực T5 -> CN)
  const latestDow = getUtcDayOfWeek(latest.drawDate);
  const wedDraw = [...recentDraws]
    .slice(-5)
    .reverse()
    .find((d) => getUtcDayOfWeek(d.drawDate) === 3);
  if (wedDraw && (latestDow === 3 || latestDow === 4 || latestDow === 5 || latestDow === 6)) {
    const db = getPrizeValue(wedDraw, 'DB');
    if (db && db.length === 5) {
      const midDigit = db[2];
      signals.push({
        ruleId: 'de_cham_thu4',
        ruleName: DE_RULES_META[0].name,
        category: 'DE',
        triggered: true,
        frameDays: 3,
        candidates: buildChamDan(midDigit),
        evidence: `GĐB Thứ 4 (${wedDraw.drawDate}) = ${db} → số giữa là "${midDigit}" → Dàn chạm ${midDigit} (19 số).`,
      });
    }
  }

  // 2. Tổng đề từ chữ số đầu GĐB ngày Thứ 2 gần nhất (trong vòng 6 kỳ gần nhất)
  const monDraw = [...recentDraws]
    .slice(-7)
    .reverse()
    .find((d) => getUtcDayOfWeek(d.drawDate) === 1);
  if (monDraw) {
    const db = getPrizeValue(monDraw, 'DB');
    if (db && db.length === 5) {
      const firstDigit = Number(db[0]);
      signals.push({
        ruleId: 'de_tong_thu2',
        ruleName: DE_RULES_META[1].name,
        category: 'DE',
        triggered: true,
        frameDays: 3,
        candidates: buildTongDan(firstDigit),
        evidence: `GĐB Thứ 2 (${monDraw.drawDate}) = ${db} → chữ số đầu là ${firstDigit} → Dàn tổng ${firstDigit} (10 số).`,
      });
    }
  }

  // 3. Chạm đề từ tổng 5 chữ số GĐB Chủ Nhật gần nhất
  const sunDraw = [...recentDraws]
    .slice(-7)
    .reverse()
    .find((d) => getUtcDayOfWeek(d.drawDate) === 0);
  if (sunDraw) {
    const db = getPrizeValue(sunDraw, 'DB');
    if (db && db.length === 5) {
      const digitSum = db.split('').reduce((acc, ch) => acc + Number(ch), 0);
      const chamDigit = String(digitSum % 10);
      signals.push({
        ruleId: 'de_cham_cn_sum',
        ruleName: DE_RULES_META[2].name,
        category: 'DE',
        triggered: true,
        frameDays: 3,
        candidates: buildChamDan(chamDigit),
        evidence: `GĐB Chủ Nhật (${sunDraw.drawDate}) = ${db} → tổng chữ số = ${digitSum} → Chạm "${chamDigit}" (19 số).`,
      });
    }
  }

  // 4. Cầu đề kẹp (ABA / AAB / BAA trong 5 chữ số GĐB mới nhất)
  const latestDb = getPrizeValue(latest, 'DB');
  if (latestDb && latestDb.length === 5) {
    let matchedPattern: string | null = null;
    for (let i = 0; i <= 2; i++) {
      const tri = latestDb.slice(i, i + 3);
      if (
        (tri[0] === tri[2] && tri[0] !== tri[1]) ||
        (tri[0] === tri[1] && tri[1] !== tri[2]) ||
        (tri[1] === tri[2] && tri[0] !== tri[1])
      ) {
        matchedPattern = tri;
        break;
      }
    }
    if (matchedPattern) {
      signals.push({
        ruleId: 'de_kep_bang',
        ruleName: DE_RULES_META[3].name,
        category: 'DE',
        triggered: true,
        frameDays: 3,
        candidates: [...KEP_BANG_DAN],
        evidence: `GĐB (${latest.drawDate}) = ${latestDb} xuất hiện cụm kẹp "${matchedPattern}" → Tín hiệu dàn Đề Kép Bằng (10 số).`,
      });
    }

    // 5 & 6: Khi Đề (2 số cuối GĐB) về Kép bằng (ABCXX)
    if (latestDb[3] === latestDb[4]) {
      const x = latestDb[3];
      const prevDigit = latestDb[2];
      const bongDuong = String((Number(x) + 5) % 10);

      signals.push({
        ruleId: 'de_gdb_kep_cham_ke',
        ruleName: DE_RULES_META[4].name,
        category: 'DE',
        triggered: true,
        frameDays: 3,
        candidates: buildChamDan(prevDigit),
        evidence: `GĐB (${latest.drawDate}) = ${latestDb} về kép đuôi "${x}${x}" → lấy số kề trước "${prevDigit}" làm dàn chạm ${prevDigit} (19 số).`,
      });

      signals.push({
        ruleId: 'de_gdb_kep_cham_bong',
        ruleName: DE_RULES_META[5].name,
        category: 'DE',
        triggered: true,
        frameDays: 3,
        candidates: dedupeSorted([...buildChamDan(x), ...buildChamDan(bongDuong)]),
        evidence: `Đề (${latest.drawDate}) về kép "${x}${x}" → nuôi dàn chạm ${x} & bóng dương ${bongDuong} (36 số, khung 3 ngày).`,
      });
    }
  }

  // 7. Cầu Pascal (GĐB + G1)
  const pascal = pascalFromDraw(latest, 'DB_G1');
  if (pascal) {
    const pair = dedupeSorted([pascal.pair, `${pascal.pair[1]}${pascal.pair[0]}`]);
    signals.push({
      ruleId: 'de_pascal_db_g1',
      ruleName: DE_RULES_META[6].name,
      category: 'DE',
      triggered: true,
      frameDays: 3,
      candidates: pair,
      evidence: `Pascal GĐB+G1 (${latest.drawDate}): ${pascal.rows.join(' → ')} → Đề ${pair.join(' - ')}.`,
    });
  }

  return signals;
}
