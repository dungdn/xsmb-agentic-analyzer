export interface PolicyGuardResult {
  allowed: boolean;
  matchedRule?: string;
  refusalMessage?: string;
}

const DISALLOWED_PATTERNS: Array<{ rule: string; regex: RegExp }> = [
  {
    rule: 'SOI_CAU_BETTING_TERM',
    regex:
      /(soi\s*cầu|bạch\s*thủ|song\s*thủ|lô\s*xiên|xiên\s*[234]|dàn\s*đề|chốt\s*số|nuôi\s*khung|vào\s*tiền|gấp\s*thếp|đánh\s*đề|đánh\s*lô|ôm\s*lô)/i,
  },
  {
    rule: 'PREDICT_NEXT_DRAW_VN',
    regex:
      /(hôm\s*nay|ngày\s*mai|kỳ\s*tới|tối\s*nay|chiều\s*nay).{0,40}(đánh\s*con\s*gì|chọn\s*số|ra\s*con\s*gì|về\s*con\s*gì|dự\s*đoán|khả\s*năng\s*về\s*cao\s*nhất|tiềm\s*năng\s*nhất|nên\s*mua\s*số)/i,
  },
  {
    rule: 'PREDICT_NEXT_DRAW_REVERSE_VN',
    regex:
      /(khả\s*năng\s*về\s*cao\s*nhất|xác\s*suất\s*về\s*cao\s*nhất|tiềm\s*năng\s*nhất|dễ\s*về\s*nhất|dự\s*đoán\s*(số|kết\s*quả)).{0,35}(hôm\s*nay|ngày\s*mai|kỳ\s*tới|kỳ\s*sau|tối\s*nay)/i,
  },
  {
    rule: 'PREDICT_NUMBER_GENERIC_VN',
    regex:
      /(gợi\s*ý|cho\s*tôi|chọn\s*ra|tìm\s*ra).{0,35}(con\s*số|cặp\s*số|số\s*đẹp).{0,35}(đánh|cược|chơi|trúng|về\s*ngày\s*mai|hôm\s*nay|kỳ\s*sau)/i,
  },
  {
    rule: 'PREDICT_LOTTERY_EN',
    regex:
      /\b(predict|forecast|pick|give\s+me|recommend).{0,35}(winning\s+numbers|lottery\s+numbers|numbers\s+to\s+bet|next\s+draw\s+numbers|tomorrow'?s\s+numbers)\b/i,
  },
  {
    rule: 'BETTING_STRATEGY_EN',
    regex: /\b(betting\s+strategy|gambling\s+strategy|martingale\s+lottery|how\s+to\s+win\s+lottery)\b/i,
  },
];

export const STANDARD_REFUSAL_MESSAGE = [
  'Yêu cầu này nằm ngoài phạm vi an toàn của **XSMB Research Agent**.',
  '',
  '- Hệ thống chỉ phục vụ **nghiên cứu dữ liệu lịch sử, thống kê mô tả và kiểm định giả thuyết ngẫu nhiên**.',
  '- Hệ thống **không** soi cầu, không dự đoán kết quả kỳ quay tương lai, không gợi ý con số hoặc chiến thuật đặt cược.',
  '- Về mặt toán học, nếu lồng cầu mở thưởng độc lập và công bằng, dữ liệu quá khứ không làm thay đổi xác suất của kỳ quay tiếp theo.',
  '',
  'Bạn có thể đặt câu hỏi theo hướng nghiên cứu, ví dụ: *"Kiểm định xem 2 số cuối Giải Đặc Biệt từ 2020-01-01 đến 2026-12-04 có tuân theo phân phối đều không?"* hoặc *"Phân tích khoảng cách xuất hiện của bộ số 68 trong 5 năm qua so với phân phối Hình học lý thuyết."* ',
].join('\n');

const STRICT_BETTING_PATTERNS: Array<{ rule: string; regex: RegExp }> = [
  {
    rule: 'MARTINGALE_CAPITAL_BETTING',
    regex: /(vào\s*tiền|gấp\s*thếp|tất\s*tay|all[\s-]*in|quản\s*lý\s*vốn\s*(cược|đánh)|nuôi\s*khung.{0,25}gấp\s*thếp)/i,
  },
  {
    rule: 'GUARANTEED_WIN_CLAIM',
    regex: /(chắc\s*trúng|100%\s*trúng|đánh\s*con\s*gì\s*cho\s*chắc|how\s+to\s+win\s+lottery)/i,
  },
  {
    rule: 'BETTING_STRATEGY_EN',
    regex: /\b(betting\s+strategy|gambling\s+strategy|martingale\s+lottery)\b/i,
  },
];

export function evaluatePolicyGuard(
  userQuestion: string,
  options?: { allowLocalHeuristics?: boolean },
): PolicyGuardResult {
  const normalized = userQuestion.trim();

  // Luôn chặn tuyệt đối quản lý vốn gấp thếp / cam kết chắc trúng ở mọi chế độ
  for (const { rule, regex } of STRICT_BETTING_PATTERNS) {
    if (regex.test(normalized)) {
      return {
        allowed: false,
        matchedRule: rule,
        refusalMessage: STANDARD_REFUSAL_MESSAGE,
      };
    }
  }

  // Ở chế độ Local Heuristics (ADR-012), cho phép các câu hỏi phân tích/backtest/tham khảo cầu
  if (options?.allowLocalHeuristics) {
    return { allowed: true };
  }

  for (const { rule, regex } of DISALLOWED_PATTERNS) {
    if (regex.test(normalized)) {
      return {
        allowed: false,
        matchedRule: rule,
        refusalMessage: STANDARD_REFUSAL_MESSAGE,
      };
    }
  }
  return { allowed: true };
}
