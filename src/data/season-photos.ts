// トップページの背景写真。写真の足し方は README「背景写真の追加」を参照。
// 見る人の「今月」に合う写真を1枚だけ表示する。同じ月に2枚以上あるときは1日ごとに入れ替わる。
export interface SeasonPhoto {
  file: string;      // public/images/season/ の中のファイル名
  months: number[];  // 表示する月（1〜12）
  place: string;     // 実際の撮影地
  pos?: string;      // 切り抜きの中心（CSS object-position）。省略時は中央
  credit?: { by: string; url: string; license: string; licenseUrl: string }; // 事務所で撮った写真では省略
}

const CC_BY_2 = { license: 'CC BY 2.0', licenseUrl: 'https://creativecommons.org/licenses/by/2.0/' };

export const SEASON_PHOTOS: SeasonPhoto[] = [
  { file: 'haru-gion-shirakawa.webp', months: [3, 4, 5], place: '祇園白川', pos: '50% 45%', credit: { by: 'Nullumayulife', url: 'https://www.flickr.com/photos/41265963/4501832429', ...CC_BY_2 } },
  { file: 'natsu-kiyomizudera.webp', months: [6, 7, 8], place: '清水寺', pos: '50% 40%', credit: { by: 'Aaron Logan', url: 'https://www.flickr.com/photos/lightmatter/2315513099', ...CC_BY_2 } },
  { file: 'aki-saimyoji.webp', months: [9, 10, 11], place: '西明寺', pos: '50% 60%', credit: { by: 'NanakoT', url: 'https://www.flickr.com/photos/nanako/2970311040', ...CC_BY_2 } },
  { file: 'fuyu-tetsugaku-no-michi.webp', months: [12, 1, 2], place: '哲学の道', pos: '50% 45%', credit: { by: 'Izu navi', url: 'https://www.flickr.com/photos/126057645@N04/16414658451', ...CC_BY_2 } },
];

const missing = Array.from({ length: 12 }, (_, i) => i + 1).filter((m) => !SEASON_PHOTOS.some((p) => p.months.includes(m)));
if (missing.length) throw new Error(`season-photos.ts: 背景写真のない月があります（${missing.join('・')}月）`);
