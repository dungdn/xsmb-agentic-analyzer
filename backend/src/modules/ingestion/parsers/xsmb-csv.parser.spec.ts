import { validateNormalizedDraw } from '../../data-quality/data-quality.validator';
import { inferXsmbStationCode, parseXsmbCsvContent } from './xsmb-csv.parser';

const SAMPLE_CSV = [
  'date,special,prize1,prize2_1,prize2_2,prize3_1,prize3_2,prize3_3,prize3_4,prize3_5,prize3_6,prize4_1,prize4_2,prize4_3,prize4_4,prize5_1,prize5_2,prize5_3,prize5_4,prize5_5,prize5_6,prize6_1,prize6_2,prize6_3,prize7_1,prize7_2,prize7_3,prize7_4',
  '2005-10-05,9852,31458,83784,55533,1812,49603,87816,4178,9624,29487,1071,9427,9811,5866,6847,5136,2585,8724,9812,8089,851,674,705,15,41,51,0',
].join('\n');

describe('XsmbCsvParser', () => {
  it('parses 27 prizes and restores missing leading zeros from integer CSV values', () => {
    const records = parseXsmbCsvContent(SAMPLE_CSV, 'xsmb.csv');
    expect(records).toHaveLength(1);

    const rec = records[0];
    expect(rec.drawDate).toBe('2005-10-05');
    expect(rec.stationCode).toBe('BACNINH'); // Wednesday
    expect(rec.results).toHaveLength(27);
    expect(rec.paddedLeadingZeroCount).toBe(5); // special, prize3_1, prize3_4, prize3_5, prize7_4

    const db = rec.results.find((r) => r.prizeCode === 'DB');
    expect(db?.resultValue).toBe('09852');
    expect(db?.last2Digits).toBe('52');
    expect(db?.last3Digits).toBe('852');

    const g7Last = rec.results.find((r) => r.prizeCode === 'G7' && r.sequenceNo === 4);
    expect(g7Last?.resultValue).toBe('00');
    expect(g7Last?.last2Digits).toBe('00');
    expect(g7Last?.last3Digits).toBeNull();

    const validation = validateNormalizedDraw(rec.drawDate, rec.results);
    expect(validation.isValid).toBe(true);
    expect(validation.issues).toHaveLength(0);
  });

  it('infers rotating XSMB station code by weekday accurately', () => {
    expect(inferXsmbStationCode('2026-11-30')).toBe('HANOI'); // Monday
    expect(inferXsmbStationCode('2026-12-01')).toBe('QUANGNINH'); // Tuesday
    expect(inferXsmbStationCode('2026-12-02')).toBe('BACNINH'); // Wednesday
    expect(inferXsmbStationCode('2026-12-03')).toBe('HANOI'); // Thursday
    expect(inferXsmbStationCode('2026-12-04')).toBe('HAIPHONG'); // Friday
    expect(inferXsmbStationCode('2026-12-05')).toBe('NAMDINH'); // Saturday
    expect(inferXsmbStationCode('2026-12-06')).toBe('THAIBINH'); // Sunday
  });
});
