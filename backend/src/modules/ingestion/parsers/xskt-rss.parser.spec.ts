import { validateNormalizedDraw } from '../../data-quality/data-quality.validator';
import { isDrawDateEligibleForSync, parseXsktRssXml } from './xskt-rss.parser';

const SAMPLE_RSS_XML = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0">
  <channel>
    <title>Kết quả xổ số Miền Bắc</title>
    <item>
      <title>KẾT QUẢ XỔ SỐ MIỀN BẮC NGÀY 04/12/2026 (Thứ Sáu)</title>
      <description><![CDATA[
        ĐB: 33320
        1: 94988
        2: 97835 - 72119
        3: 83355 - 65387 - 92087 - 61142 - 77129 - 92597
        4: 7643 - 1119 - 2586 - 7653
        5: 7954 - 4164 - 9409 - 0453 - 9468 - 9197
        6: 181 - 943 - 061
        7: 08 - 34 - 92 - 16
      ]]></description>
      <link>https://xskt.com.vn/xsmb/ngay-4-12-2026</link>
      <pubDate>Fri, 04 Dec 2026 18:35:00 +0700</pubDate>
    </item>
  </channel>
</rss>`;

describe('XsktRssParser', () => {
  it('parses full 27 prizes from RSS XML and preserves leading zeros', () => {
    const records = parseXsktRssXml(SAMPLE_RSS_XML, 'https://xskt.com.vn/rss-feed/mien-bac-xsmb.rss');
    expect(records).toHaveLength(1);

    const rec = records[0];
    expect(rec.drawDate).toBe('2026-12-04');
    expect(rec.results).toHaveLength(27);

    const g7First = rec.results.find((r) => r.prizeCode === 'G7' && r.sequenceNo === 1);
    expect(g7First?.resultValue).toBe('08');
    expect(g7First?.last2Digits).toBe('08');

    const validation = validateNormalizedDraw(rec.drawDate, rec.results);
    expect(validation.isValid).toBe(true);
  });

  it('enforces post-draw 19:00 UTC+7 cutoff for current-day sync', () => {
    // 2026-12-05 18:20 UTC+7 = 2026-12-05 11:20 UTC -> chưa đủ 19:00 VN
    const duringLiveDraw = new Date('2026-12-05T11:20:00.000Z');
    expect(isDrawDateEligibleForSync('2026-12-05', duringLiveDraw)).toBe(false);
    expect(isDrawDateEligibleForSync('2026-12-04', duringLiveDraw)).toBe(true);

    // 2026-12-05 19:05 UTC+7 = 2026-12-05 12:05 UTC -> đã qua 19:00 VN
    const afterCutoff = new Date('2026-12-05T12:05:00.000Z');
    expect(isDrawDateEligibleForSync('2026-12-05', afterCutoff)).toBe(true);
  });
});
