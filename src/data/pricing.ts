// 料金の公開額（税別・目安）。料金目安ページ、トップ、見積ボット、AI向けの窓口、見積書がすべてここを読む。
// 金額を変えたら PRICING_UPDATED も直し、窓口の Worker（worker/estimate）もデプロイし直す。
export const PRICING_UPDATED = '2026-11-07';
export const TAX_RATE_PERCENT = 10;
export const ESTIMATE_VALID_DAYS = 30; // 概算お見積書の有効期限（日数。2026-12-28 本人決定）

const yen = (n: number) => `${n.toLocaleString('en-US')}円`;

// 月額顧問：従業員数の上限と月額。これより多い人数は別途お見積り
export const ADVISORY = [
  { min: 1, max: 4, fee: 20000 }, { min: 5, max: 9, fee: 30000 }, { min: 10, max: 19, fee: 40000 },
  { min: 20, max: 29, fee: 50000 }, { min: 30, max: 49, fee: 65000 },
] as const;
export const EMPLOYEES_LIMIT = 49;

export const PAYROLL = { base: 10000, perPerson: 1000 } as const;
export const YEAR_END = { base: 10000, perPerson: 1500 } as const;
export const PAYROLL_SETUP = 50000;
export const SPOT = {
  rules_new: { label: '就業規則 新規作成', fee: 200000, from: true },
  rules_revise: { label: '就業規則 改定', fee: 50000, from: true },
  regulations: { label: '諸規程', unit: '本', fee: 50000, from: true },
  subsidy: { label: '助成金申請（着手金）', unit: '件', fee: 30000, from: false },
  procedures: { label: '単発の手続き', unit: '件', fee: 10000, from: true },
  inspection: { label: '労働基準監督署の調査立会い', unit: '回', fee: 50000, from: true },
} as const;
export const SUBSIDY_SUCCESS_FEE = '支給額の15〜20%';

// ---- 表示用（上の数字から作る） ----
export const MONTHLY_FEES: [string, string][] = [
  ...ADVISORY.map((r): [string, string] => [`${r.min}〜${r.max}名`, `${yen(r.fee)}〜`]),
  [`${EMPLOYEES_LIMIT + 1}名以上`, '別途お見積り'],
];
export const MONTHLY_FEES_NOTE = '手続き代行・労務相談無制限・法改正のご案内・算定基礎届・年度更新を含みます。';
export const EMPLOYEES_NOTE = '従業員数には、給与計算を行う役員やパート・アルバイトの方を含みます。';
export const PAYROLL_FEES: [string, string][] = [
  ['月次給与計算', `${yen(PAYROLL.base)}＋1名あたり${yen(PAYROLL.perPerson)}`],
  ['賞与計算', '1回あたり月次と同額'],
  ['年末調整', `${yen(YEAR_END.base)}＋1名あたり${yen(YEAR_END.perPerson)}`],
];
export const SETUP_FEES: [string, string][] = [
  ['初期セットアップ（顧問契約）', '顧問料1か月分'],
  ['給与計算の初期設定・自動化構築', `${yen(PAYROLL_SETUP)}〜`],
];
export const SPOT_FEES: [string, string][] = [
  [SPOT.rules_new.label, `${yen(SPOT.rules_new.fee)}〜`],
  [SPOT.rules_revise.label, `${yen(SPOT.rules_revise.fee)}〜`],
  [`${SPOT.regulations.label}（1本あたり）`, `${yen(SPOT.regulations.fee)}〜`],
  ['助成金申請', `着手金${yen(SPOT.subsidy.fee)}＋${SUBSIDY_SUCCESS_FEE}`],
  [`${SPOT.procedures.label}（1件あたり）`, `${yen(SPOT.procedures.fee)}〜`],
  [`${SPOT.inspection.label}（1回あたり）`, `${yen(SPOT.inspection.fee)}〜`],
];
