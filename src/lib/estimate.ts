// 概算見積の計算と、発言の読み取り。ボットの画面、AI向けの窓口（Worker）、見積書ページで同じものを使う。
// 金額はすべてここで計算する。AIには金額を書かせない。
import {
  ADVISORY, EMPLOYEES_LIMIT, PAYROLL, YEAR_END, PAYROLL_SETUP, SPOT, SUBSIDY_SUCCESS_FEE,
  PRICING_UPDATED, TAX_RATE_PERCENT, EMPLOYEES_NOTE,
} from '../data/pricing.ts';

export const ORIGIN = 'https://okura-sr.jp';

// ---------- 条件（引数） ----------
export const PARAMS = {
  employees: { min: 1, max: 9999, desc: '従業員数。給与計算を行う役員やパートを含む' },
  advisory: { min: 0, max: 1, desc: '月額顧問を頼むなら1' },
  payroll: { min: 0, max: 1, desc: '月次の給与計算を頼むなら1（顧問契約への追加）' },
  bonus: { min: 0, max: 12, desc: '賞与計算の年間の回数' },
  year_end: { min: 0, max: 1, desc: '年末調整を頼むなら1' },
  rules_new: { min: 0, max: 1, desc: '就業規則の新規作成なら1' },
  rules_revise: { min: 0, max: 1, desc: '就業規則の改定なら1' },
  regulations: { min: 0, max: 20, desc: '諸規程の本数' },
  subsidy: { min: 0, max: 10, desc: '助成金申請の件数' },
  procedures: { min: 0, max: 50, desc: '単発の手続きの件数' },
  inspection: { min: 0, max: 10, desc: '労働基準監督署の調査立会いの回数' },
  training: { min: 0, max: 1, desc: '教育研修なら1（金額は別途お見積り）' },
  hr_system: { min: 0, max: 1, desc: '人事制度の設計なら1（金額は別途お見積り）' },
} as const;
export type Key = keyof typeof PARAMS;
export type Draft = Partial<Record<Key, number>>;
export const KEYS = Object.keys(PARAMS) as Key[];
const SERVICE_KEYS = KEYS.filter((k) => k !== 'employees');

const valid = (k: Key, v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= PARAMS[k].min && v <= PARAMS[k].max;

/** 範囲外や知らない項目を捨てる */
export function clean(input: unknown): Draft {
  const out: Draft = {};
  if (!input || typeof input !== 'object') return out;
  for (const k of KEYS) {
    const v = (input as Record<string, unknown>)[k];
    if (valid(k, v)) out[k] = v;
  }
  return out;
}

export const hasService = (d: Draft) => SERVICE_KEYS.some((k) => (d[k] ?? 0) > 0);
const needsEmployees = (d: Draft) => !!(d.advisory || d.payroll || d.bonus || d.year_end);

/** URLの引数を読む。不正な値は、送られた値を写さずに理由だけを返す */
export function fromQuery(q: URLSearchParams): { params: Draft; errors: string[] } {
  const params: Draft = {};
  const errors: string[] = [];
  let unknown = false;
  const seen = new Set<string>();
  for (const [k, raw] of q) {
    if (k === 'format' || k.startsWith('utm_')) continue;
    if (!Object.hasOwn(PARAMS, k)) { unknown = true; continue; }
    const key = k as Key;
    if (seen.has(k)) { errors.push(`${k}: 1回だけ指定してください`); continue; }
    seen.add(k);
    const n = /^\d{1,4}$/.test(raw) ? Number(raw) : NaN;
    if (valid(key, n)) params[key] = n;
    else errors.push(`${k}: ${PARAMS[key].min}〜${PARAMS[key].max}の整数で指定してください（${PARAMS[key].desc}）`);
  }
  if (unknown) errors.push(`使えない引数があります。使える引数: ${KEYS.join(', ')}, format。会社名や個人名は受け取りません`);
  if (!errors.length) {
    if (!hasService(params)) errors.push('依頼内容を1つ以上指定してください（例: advisory=1）');
    else if (needsEmployees(params) && !params.employees) errors.push('employees: 顧問、給与計算、賞与計算、年末調整の計算に必要です');
  }
  return { params, errors };
}

export function toQuery(d: Draft): string {
  const q = new URLSearchParams();
  for (const k of KEYS) if (d[k] !== undefined && (k !== 'employees' || needsEmployees(d))) if (d[k]! > 0) q.set(k, String(d[k]));
  return q.toString();
}

// ---------- 計算 ----------
export type Timing = 'monthly' | 'yearly' | 'initial' | 'spot';
export interface Item { key: string; label: string; basis: string; timing: Timing; amount: number; from: boolean; firstYear: number }
export interface Estimate {
  params: Draft;
  items: Item[];
  separate: { label: string; reason: string }[];
  // null は「計算できる項目がない」
  totals: { monthly: Total | null; initialAndSpot: Total | null; firstYear: Total | null };
  notes: string[];
}
export interface Total { amount: number; from: boolean; tax: number; withTax: number }

export const yen = (n: number, from = false) => `${n.toLocaleString('en-US')}円${from ? '〜' : ''}`;
export const TIMING_LABEL: Record<Timing, string> = { monthly: '毎月', yearly: '年ごと', initial: '初期', spot: 'スポット' };

export function compute(input: Draft): Estimate {
  const p = clean(input);
  const items: Item[] = [];
  const separate: Estimate['separate'] = [];
  const add = (key: string, label: string, basis: string, timing: Timing, amount: number, from: boolean) =>
    items.push({ key, label, basis, timing, amount, from, firstYear: timing === 'monthly' ? amount * 12 : amount });
  const n = p.employees ?? 0;
  const wantsPayroll = !!(p.payroll || p.bonus || p.year_end);

  if (n > EMPLOYEES_LIMIT) {
    const reason = `従業員${EMPLOYEES_LIMIT + 1}名以上のため`;
    if (p.advisory) separate.push({ label: '月額顧問', reason });
    if (wantsPayroll) separate.push({ label: '給与計算（賞与・年末調整を含む）', reason });
  } else if (n > 0) {
    if (p.advisory) {
      const band = ADVISORY.find((r) => n >= r.min && n <= r.max)!;
      add('advisory', '月額顧問', `従業員${band.min}〜${band.max}名`, 'monthly', band.fee, true);
    }
    if (wantsPayroll && !p.advisory) {
      separate.push({ label: '給与計算（賞与・年末調整を含む）', reason: '顧問契約に追加する料金のため、給与計算だけのご依頼は内容をうかがってお見積り' });
    } else if (wantsPayroll && !p.payroll) {
      separate.push({ label: '賞与計算・年末調整', reason: '月次の給与計算を含まないご依頼は、内容をうかがってお見積り' });
    } else if (p.payroll) {
      const monthly = PAYROLL.base + PAYROLL.perPerson * n;
      const basis = `${yen(PAYROLL.base)}＋${yen(PAYROLL.perPerson)}×${n}名`;
      add('payroll', '月次給与計算', basis, 'monthly', monthly, false);
      if (p.bonus) add('bonus', '賞与計算', `${yen(monthly)}×年${p.bonus}回`, 'yearly', monthly * p.bonus, false);
      if (p.year_end) add('year_end', '年末調整', `${yen(YEAR_END.base)}＋${yen(YEAR_END.perPerson)}×${n}名`, 'yearly', YEAR_END.base + YEAR_END.perPerson * n, false);
    }
    if (p.advisory) {
      const band = ADVISORY.find((r) => n >= r.min && n <= r.max)!;
      add('advisory_setup', '初期セットアップ（顧問契約）', '顧問料1か月分', 'initial', band.fee, true);
      if (p.payroll) add('payroll_setup', '給与計算の初期設定・自動化構築', '初回のみ', 'initial', PAYROLL_SETUP, true);
    }
  }
  for (const k of ['rules_new', 'rules_revise', 'regulations', 'subsidy', 'procedures', 'inspection'] as const) {
    const count = p[k] ?? 0;
    if (!count) continue;
    const s = SPOT[k];
    const basis = 'unit' in s ? `${yen(s.fee, s.from)}×${count}${s.unit}` : '1式';
    add(k, s.label, basis, 'spot', s.fee * count, s.from);
  }
  if (p.subsidy) separate.push({ label: '助成金申請（成功報酬）', reason: `${SUBSIDY_SUCCESS_FEE}。支給額が決まってから計算` });
  if (p.training) separate.push({ label: '教育研修', reason: '内容・時間・人数に応じてお見積り' });
  if (p.hr_system) separate.push({ label: '人事制度の設計', reason: '内容をうかがってお見積り' });

  const total = (list: Item[], f: (i: Item) => number): Total | null => {
    if (!list.length) return null;
    const amount = list.reduce((a, i) => a + f(i), 0);
    const tax = Math.floor((amount * TAX_RATE_PERCENT) / 100);
    return { amount, from: list.some((i) => i.from), tax, withTax: amount + tax };
  };
  const notes = [
    '掲載の料金表から自動で計算した目安です。正式な見積や契約の申込みではありません。正式な料金はお見積書でご提示します。',
    '金額は税別です。業務量や難易度により増減する場合があります。',
    '「〜」の付く金額は下限の目安です。',
    ...(needsEmployees(p) ? [EMPLOYEES_NOTE] : []),
    ...(items.some((i) => i.timing === 'monthly') ? ['初年度の合計は、毎月の金額を12か月分として、年ごと・初期・スポットの金額を足したものです。'] : []),
    ...(separate.length ? ['「別途お見積り」の項目は、合計に含めていません。'] : []),
  ];
  return {
    params: p, items, separate, notes,
    totals: {
      monthly: total(items.filter((i) => i.timing === 'monthly'), (i) => i.amount),
      initialAndSpot: total(items.filter((i) => i.timing === 'initial' || i.timing === 'spot'), (i) => i.amount),
      firstYear: total(items, (i) => i.firstYear),
    },
  };
}

// ---------- AI向けの窓口の返答 ----------
const pub = (t: Total | null) => (t ? { amount: t.amount, is_minimum: t.from, display: yen(t.amount, t.from) } : null);
export function toApi(e: Estimate) {
  const q = toQuery(e.params);
  return {
    type: '概算（目安・税別）',
    office: '大倉社会保険労務士事務所（京都・代表 大倉教晃）',
    formal_quote: false,
    currency: 'JPY',
    tax_included: false,
    conditions: e.params,
    items: e.items.map((i) => ({ label: i.label, basis: i.basis, timing: TIMING_LABEL[i.timing], amount: i.amount, is_minimum: i.from, display: yen(i.amount, i.from) })),
    quoted_separately: e.separate,
    totals: { monthly: pub(e.totals.monthly), initial_and_spot: pub(e.totals.initialAndSpot), first_year: pub(e.totals.firstYear) },
    notes: e.notes,
    price_list_updated: PRICING_UPDATED,
    price_list_url: `${ORIGIN}/pricing/`,
    estimate_sheet_url: `${ORIGIN}/estimate/sheet/?${q}`,
    contact: { url: `${ORIGIN}/contact/`, email: 'noriaki@okura-sr.jp', formal_quote_api: `${ORIGIN}/agents/` },
  };
}
export function toMarkdown(e: Estimate): string {
  const a = toApi(e);
  const t = (x: { display: string } | null) => x?.display ?? '計算できる項目なし';
  return [
    '# 概算お見積り（目安・税別）', '', a.office, '',
    ...(a.items.length ? ['| 項目 | 時期 | 計算の根拠 | 金額 |', '| --- | --- | --- | --- |', ...a.items.map((i) => `| ${i.label} | ${i.timing} | ${i.basis} | ${i.display} |`), ''] : []),
    ...(a.quoted_separately.length ? ['別途お見積り:', ...a.quoted_separately.map((s) => `- ${s.label}（${s.reason}）`), ''] : []),
    `- 毎月の合計: ${t(a.totals.monthly)}`, `- 初期・スポットの合計: ${t(a.totals.initial_and_spot)}`, `- 初年度の合計: ${t(a.totals.first_year)}`, '',
    ...a.notes.map((n) => `- ${n}`), '',
    `料金表の更新日: ${a.price_list_updated}（${a.price_list_url}）`,
    `見積書（PDFにできるページ）: ${a.estimate_sheet_url}`,
    `お問い合わせ: ${a.contact.url} ／ ${a.contact.email}`, '',
  ].join('\n');
}

// ---------- 番号の検査 ----------
const KANJI_DIGIT: Record<string, string> = { 〇: '0', 零: '0', 一: '1', 二: '2', 三: '3', 四: '4', 五: '5', 六: '6', 七: '7', 八: '8', 九: '9', 壱: '1', 弐: '2', 参: '3', '○': '0', '◯': '0' };
/** 区切りを含めて10桁以上続く数字があるか。マイナンバーのほか電話番号なども対象になる */
export function hasMyNumber(s: string): boolean {
  const t = s.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[〇零一二三四五六七八九壱弐参○◯]/g, (c) => KANJI_DIGIT[c]);
  return /\d(?:[\s\p{P}\p{S}ーの]{0,3}\d){9,}/u.test(t);
}

// ---------- 発言の読み取り（簡易モード。AIを使わない） ----------
export type Question = 'employees' | 'services' | 'payroll' | 'bonus' | 'year_end' | 'rules_kind' | 'done';
export type Topic = 'none' | 'employees_range' | 'rules_kind' | 'price_fixed' | 'other';
export interface Reading { patch: Draft; topic: Topic }

function kanjiNumber(s: string): number {
  let total = 0, cur = 0;
  if (!/[十百]/.test(s)) return Number([...s].map((c) => KANJI_DIGIT[c] ?? '').join(''));
  for (const c of s) {
    if (c === '百') { total += (cur || 1) * 100; cur = 0; } else if (c === '十') { total += (cur || 1) * 10; cur = 0; } else cur = Number(KANJI_DIGIT[c]);
  }
  return total + cur;
}
const NO = '(?:は|も|の依頼は|の計算は)?(?:いら|要ら|不要|なし|無し|ない|無い|ありません|必要な|必要あ|頼ま|結構|外し|除い|やめ|自社)';
const has = (t: string, w: string) => new RegExp(w).test(t);
/** 言葉が出ていれば1、「不要」などが続けば0、出ていなければ undefined */
const flag = (t: string, w: string): number | undefined => (has(t, `(?:${w})${NO}`) ? 0 : has(t, w) ? 1 : undefined);

export function parse(text: string, last: Question = 'services', now: Draft = {}): Reading {
  const t = text.normalize('NFKC').replace(/[\s,]/g, '')
    .replace(/[〇一二三四五六七八九十百]+(?=人|名|回|本|件)/g, (m) => String(kanjiNumber(m)))
    // 依頼ではない言葉（使っているソフト、ほかの顧問の先生）は読まない
    .replace(/(?:給与|給料)(?:計算)?(?:ソフト|システム|アプリ)/g, 'ソフト').replace(/顧問の?(?:社労士|社会保険労務士|税理士|弁護士|会計士)/g, '先生');
  const patch: Draft = {};
  let topic: Topic = 'none';

  // 人数。人数のあとの「うち〜」と「〜を含む」は内数なので足さない。「合計」があればそれを使う。区分ごとの人数は足す
  const MOVE = /(\d{1,4})(?:人|名)(?:ほど|くらい|ぐらい)?(?:が|を|の|に)?(増|減|追加|入社|採用|入る|入り|退社|退職|辞め|やめ)[^。、]*/g;
  const outer = t
    .replace(/(?<=\d(?:人|名)(?:です|いて|います|で|の|[。、(])*)(?:その|この)?うち[^。]*/g, '')
    .replace(/[^\d。、人名]{0,8}\d{1,4}(?:人|名)(?:を|も)?(?:含|込)[むめみ](?:て)?/g, '')
    .replace(MOVE, '');
  // 「2人増えた」は今の人数に足し引きする。これから入る人・辞める人の人数は、総数として読まない
  const change = [...t.matchAll(MOVE)].filter((m) => /[増減]|追加/.test(m[2])).reduce((a, m) => a + (m[2] === '減' ? -1 : 1) * Number(m[1]), 0);
  const range = /\d{1,4}(?:人|名)?(?:〜|~|から|-|–|—|ー|−)\d{1,4}(?:人|名)/.test(outer);
  const sum = outer.match(/(?:合計|全部で|全員で|あわせて|合わせて|計)(\d{1,4})(?:人|名)/);
  const all = [...outer.matchAll(/(役員|取締役|代表|社長|正社員|契約社員|派遣社員|社員|従業員|スタッフ|パート|アルバイト|バイト|嘱託)?(?:さん|の方)?(?:が|は|を|:)?(\d{1,4})(?:人|名)/g)];
  if (range) topic = 'employees_range'; // 幅があるときは決めずに聞き返す
  else if (sum) patch.employees = Number(sum[1]);
  else if (all.length > 1 && all.every((m) => m[1])) patch.employees = all.reduce((a, m) => a + Number(m[2]), 0);
  else if (all.length) patch.employees = Number(all[0][2]);
  else if (last === 'employees' && /^\d{1,4}(?:です)?[。.]?$/.test(t)) patch.employees = parseInt(t, 10);
  else if (change && now.employees) patch.employees = now.employees + change;

  // 依頼内容
  const advisory = flag(t, '顧問|手続き代行|労務相談');
  const payroll = flag(t, '給与計算|給料計算|給与の計算');
  if (advisory !== undefined) patch.advisory = advisory;
  if (payroll !== undefined) patch.payroll = payroll;
  if (/給与計算(?:だけ|のみ)/.test(t)) { patch.payroll = 1; patch.advisory = 0; }
  if (/顧問(?:契約)?(?:だけ|のみ)/.test(t)) Object.assign(patch, { advisory: 1, payroll: 0, bonus: 0, year_end: 0 });

  const bonusWord = '賞与計算|賞与|ボーナス';
  const bonusCount = t.match(/(?:賞与|ボーナス)[^。、\d]{0,8}(\d{1,2})回/) ?? (last === 'bonus' ? t.match(/(\d{1,2})回?/) : null);
  if (flag(t, bonusWord) === 0) patch.bonus = 0;
  else if (bonusCount) patch.bonus = Number(bonusCount[1]);
  const yearEnd = flag(t, '年末調整|年調');
  if (yearEnd !== undefined) patch.year_end = yearEnd;

  if (has(t, '就業規則')) {
    if (has(t, '改定|改訂|変更|見直|直し|更新')) patch.rules_revise = 1;
    else if (has(t, '新規|作成|作り|作って|つくり|ない|初めて')) patch.rules_new = 1;
    else topic = 'rules_kind';
  } else if (last === 'rules_kind') {
    if (has(t, '改定|改訂|変更|見直|直し')) patch.rules_revise = 1;
    else if (has(t, '新規|作成|作り|作って|新しく')) patch.rules_new = 1;
  }
  const count = (w: string, unit: string) => {
    if (!has(t, w)) return undefined;
    if (flag(t, w) === 0) return 0;
    return Number(t.match(new RegExp(`(?:${w})[^。、\\d]{0,8}(\\d{1,2})${unit}`))?.[1] ?? t.match(new RegExp(`(\\d{1,2})${unit}の?(?:${w})`))?.[1] ?? 1);
  };
  const set = (k: Key, v: number | undefined) => { if (v !== undefined) patch[k] = v; };
  set('regulations', count('(?:諸|賃金|育児|介護|旅費|出張|退職金|テレワーク|在宅勤務|ハラスメント)規程', '本'));
  set('subsidy', count('助成金', '件'));
  if (!has(t, '手続き代行')) set('procedures', count('(?:単発|スポット)の?手続き?|(?:入社|退社|入退社)の手続き', '件'));
  set('inspection', count('調査の?立ち?会い?|労基署の?調査|監督署の?調査', '回'));
  if (has(t, '研修')) patch.training = 1;
  if (has(t, '人事制度|評価制度|等級制度')) patch.hr_system = 1;

  // 「はい」「いいえ」「なし」
  const no = /^(?:いいえ|いや|なし|無し|ない|不要|いら|要ら|結構|ありません|必要(?:ない|ありません)|頼ま)/.test(t);
  const yes = !no && /^(?:はい|お願い|頼み|あり|有り|必要|希望|そう)/.test(t);
  if (last === 'payroll' && patch.payroll === undefined && (yes || no)) patch.payroll = yes ? 1 : 0;
  if (last === 'year_end' && patch.year_end === undefined && (yes || no)) patch.year_end = yes ? 1 : 0;
  if (last === 'bonus' && patch.bonus === undefined && no) patch.bonus = 0;

  if (has(t, '半額|値引|割引|安く|まけて|無料に|円にして|0円')) topic = 'price_fixed';
  const cleaned = clean(patch);
  if (topic === 'none' && !Object.keys(cleaned).length) topic = 'other';
  return { patch: cleaned, topic };
}

/** 今の条件に、読み取った変更を重ねる */
export function merge(now: Draft, patch: Draft): Draft {
  const d = { ...clean(now), ...clean(patch) };
  if (patch.rules_new) d.rules_revise = 0;
  if (patch.rules_revise) d.rules_new = 0;
  if (patch.payroll === 0) { d.bonus = 0; d.year_end = 0; }
  return d;
}

/** 次に聞くこと。会話の進め方もAIではなくここで決める */
export function nextQuestion(d: Draft): Question {
  if (!hasService(d)) return d.employees ? 'services' : 'employees';
  if (needsEmployees(d) && !d.employees) return 'employees';
  if ((d.employees ?? 0) > EMPLOYEES_LIMIT) return 'done';
  if (d.advisory && d.payroll === undefined && !d.bonus && !d.year_end) return 'payroll';
  if (d.advisory && d.payroll && d.bonus === undefined) return 'bonus';
  if (d.advisory && d.payroll && d.year_end === undefined) return 'year_end';
  return 'done';
}
