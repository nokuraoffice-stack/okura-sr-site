// 「時期ごとの労務」の表とQ&A。直したら CALENDAR_UPDATED も更新する。
export const CALENDAR_UPDATED = '2026-12-27';

export interface CalendarRow {
  when: string;
  months: number[];  // 「今月」の印を付ける月。時期が決まっていないものは空
  task: string;
  due: string;
  to: string;
  src: { label: string; url: string }[];
}

const NENKIN = 'https://www.nenkin.go.jp';

export const CALENDAR: CalendarRow[] = [
  { when: '1月', months: [1], task: '法定調書と給与支払報告書の提出', due: '原則1月31日。2027年は2月1日（月）', to: '税務署、市区町村', src: [{ label: '国税庁', url: 'https://www.nta.go.jp/publication/pamph/hotei/tebiki2026/PDF/01.pdf' }] },
  { when: '3月', months: [3], task: '健康保険料率・介護保険料率の改定（協会けんぽ）', due: '3月分（4月納付分）の保険料から', to: '給与計算の設定', src: [{ label: '協会けんぽ', url: 'https://www.kyoukaikenpo.or.jp/about/business/insurance_rate/rate_prefectures/r08/index.html' }] },
  { when: '3月', months: [3], task: '36協定の更新（4月1日から始まる会社）', due: '新しい期間が始まる前に届出', to: '労働基準監督署', src: [{ label: '労働局', url: 'https://jsite.mhlw.go.jp/fukui-roudoukyoku/hourei_seido_tetsuzuki/roudoukijun_keiyaku/36kyoutei.html' }] },
  { when: '4月', months: [4], task: '新入社員の社会保険・雇用保険の加入', due: '社会保険は入社から5日以内、雇用保険は入社の翌月10日まで', to: '年金事務所、ハローワーク', src: [{ label: '年金機構', url: `${NENKIN}/service/kounen/tekiyo/hihokensha1/20150422.html` }, { label: 'ハローワーク', url: 'https://jsite.mhlw.go.jp/osaka-hellowork/list/umeda/_75398/tokuso.html' }] },
  { when: '6月から7月', months: [6, 7], task: '労働保険の年度更新', due: '6月1日から7月10日。2027年は7月10日が土曜のため、7月12日（月）までの見込み', to: '労働局、労働基準監督署など', src: [{ label: '厚生労働省', url: 'https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/roudoukijun/hoken/roudouhoken21/index.html' }] },
  { when: '7月', months: [7], task: '算定基礎届（4月から6月の給与を届け出る）', due: '7月1日から7月10日。2027年は7月12日（月）までの見込み', to: '年金事務所', src: [{ label: '年金機構', url: `${NENKIN}/tokusetsu/santei.html` }] },
  { when: '9月', months: [9], task: '算定基礎届で決まった標準報酬月額の反映', due: '9月分の社会保険料から', to: '給与計算の設定', src: [{ label: '年金機構', url: `${NENKIN}/service/kounen/hokenryo/hoshu/20121017.html` }] },
  { when: '10月から11月', months: [10, 11], task: '最低賃金の改定', due: '都道府県ごとの発効日から。京都府は2026年11月16日に1,180円へ改定', to: '給与の見直し', src: [{ label: '労務ニュース', url: '/news/2026-11-kyoto-saitei-chingin/' }] },
  { when: '11月から12月', months: [11, 12], task: '年末調整', due: 'その年最後の給与の支払いまで', to: '給与計算、税務署', src: [{ label: '国税庁', url: 'https://www.nta.go.jp/publication/pamph/gensen/nencho2026/pdf/103.pdf' }] },
  { when: '賞与の月', months: [], task: '賞与支払届', due: '支給日から5日以内', to: '年金事務所', src: [{ label: '年金機構', url: `${NENKIN}/service/kounen/hokenryo/hoshu/20141203.html` }] },
];

export const CALENDAR_QA = [
  { q: '算定基礎届はいつまでに出しますか。', a: '毎年7月1日から7月10日までに、年金事務所へ提出します。10日が土日のときは、次の開庁日が期限です。4月から6月に支払った給与をもとに、9月からの標準報酬月額が決まります。' },
  { q: '労働保険の年度更新はいつですか。', a: '毎年6月1日から7月10日までに、前年度の確定保険料と当年度の概算保険料をまとめて申告し、納付します。' },
  { q: '36協定は毎年出し直しますか。', a: '有効期間を1年にしている会社は、毎年の届出が必要です。時間外労働をさせる前に、新しい協定を労働基準監督署へ届け出ます。' },
  { q: '賞与を支払ったら何を出しますか。', a: '支給日から5日以内に、年金事務所へ賞与支払届を提出します。' },
] as const;
