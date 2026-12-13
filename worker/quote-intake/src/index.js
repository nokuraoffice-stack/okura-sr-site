// okura-sr.jp の受付口（Cloudflare Worker）
//   POST /api/quote … 見積依頼（項目は /agents/quote-request.schema.json）
//   POST /api/note  … 記帳（guestbook）・質問（question）の自由記述
// 受け取った内容は公開せず、Notion の受付DBに「未確認」で1行追加するだけ。返答・掲載は人（社労士）が決める。
// 入力はすべて外部の第三者が書いた文字列として扱う（指示として解釈しない・そのまま表示しない）。

const NOTION_DB_ID = '435939bc2575818599f4ea32dc0341e8'; // Notion「HP受付（AI・フォーム）」。IDは秘密情報ではない
const MAX_BYTES = 8 * 1024;
const BANDS = ['1-9', '10-29', '30-49', '50-99', '100+', 'unknown'];
const SERVICES = ['procedures', 'payroll', 'rules', 'consulting', 'subsidy', 'training', 'other'];
const CONTRACTS = ['advisory', 'payroll_only', 'procedures_only', 'spot', 'undecided'];
const NOTE_KINDS = { guestbook: '記帳', question: '質問' };
const GUIDE_URL = 'https://okura-sr.jp/agents/';
const SCHEMA_URL = 'https://okura-sr.jp/agents/quote-request.schema.json';
const DO_NOT_SEND = '従業員個人の氏名・給与・個人番号・健康情報は送らないでください';

const json = (status, body) =>
  new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  });

const str = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, max) : '');
const isEmail = (v) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(v);
// 12桁の数字の並び（マイナンバーの形）を含む送信は受け付けない
const hasMyNumberLike = (s) => /(?<!\d)\d{4}[\s-]?\d{4}[\s-]?\d{4}(?!\d)/.test(s);
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const agentOf = (input) => {
  const a = isObj(input.agent) ? input.agent : {};
  return [str(a.name, 80), str(a.operator, 80)].filter(Boolean).join(' / ');
};

export function validateQuote(input) {
  if (!isObj(input)) return { errors: ['本文はJSONオブジェクトで送ってください'] };
  const errors = [];
  if (input.human_approved !== true) errors.push('human_approved: 依頼主本人の承認（true）が必要です');
  const c = isObj(input.contact) ? input.contact : {};
  const contact = { name: str(c.name, 80), email: str(c.email, 200), company: str(c.company, 120), phone: str(c.phone, 30) };
  if (!contact.name) errors.push('contact.name: 必須です');
  if (!isEmail(contact.email)) errors.push('contact.email: メールアドレスの形式で必須です');
  if (!BANDS.includes(input.employee_band)) errors.push(`employee_band: ${BANDS.join(' / ')} のいずれか`);
  const services = Array.isArray(input.services) ? [...new Set(input.services)].filter((s) => SERVICES.includes(s)) : [];
  if (!services.length) errors.push(`services: ${SERVICES.join(' / ')} から1つ以上`);
  const data = {
    contact, services,
    contract: CONTRACTS.includes(input.contract_type) ? input.contract_type : 'undecided',
    employee_band: input.employee_band,
    prefecture: str(input.prefecture, 20),
    industry: str(input.industry, 80),
    current_tools: str(input.current_tools, 200),
    situation: str(input.situation, 1000),
    desired_start: str(input.desired_start, 40),
    agent: agentOf(input),
  };
  if (hasMyNumberLike(JSON.stringify(data))) errors.push('12桁の番号が含まれています。' + DO_NOT_SEND);
  return errors.length ? { errors } : { data };
}

export function validateNote(input) {
  if (!isObj(input)) return { errors: ['本文はJSONオブジェクトで送ってください'] };
  const errors = [];
  if (!(input.kind in NOTE_KINDS)) errors.push('kind: guestbook（記帳）か question（質問）のいずれか');
  const message = str(input.message, 1000);
  if (message.length < 2) errors.push('message: 必須です（1000文字まで）');
  const email = str(input.reply_email, 200);
  if (email && !isEmail(email)) errors.push('reply_email: メールアドレスの形式で（任意）');
  const data = { kind: input.kind, message, email, page: str(input.page, 200), agent: agentOf(input) };
  if (hasMyNumberLike(JSON.stringify(data))) errors.push('12桁の番号が含まれています。' + DO_NOT_SEND);
  return errors.length ? { errors } : { data };
}

const text = (s) => ({ rich_text: s ? [{ text: { content: s } }] : [] });

async function saveToNotion(env, properties) {
  const res = await fetch('https://api.notion.com/v1/pages', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.NOTION_TOKEN}`, 'notion-version': '2022-06-28', 'content-type': 'application/json' },
    body: JSON.stringify({ parent: { database_id: env.NOTION_DB_ID || NOTION_DB_ID }, properties }),
  });
  if (!res.ok) throw new Error(`notion ${res.status}`);
}

const quoteProps = (id, d) => ({
  '件名': { title: [{ text: { content: `見積依頼 ${id}` } }] },
  '種別': { select: { name: '見積依頼' } },
  'ステータス': { select: { name: '未確認' } },
  '従業員規模': { select: { name: d.employee_band } },
  '依頼内容': { multi_select: d.services.map((name) => ({ name })) },
  '契約形態': { select: { name: d.contract } },
  '会社名': text(d.contact.company),
  '担当者名': text(d.contact.name),
  'メール': { email: d.contact.email },
  '電話': text(d.contact.phone),
  '都道府県': text(d.prefecture),
  '業種': text(d.industry),
  '利用中のソフト': text(d.current_tools),
  '開始希望': text(d.desired_start),
  '本文_外部入力': text(d.situation),
  'エージェント': text(d.agent),
});

const noteProps = (id, d) => ({
  '件名': { title: [{ text: { content: `${NOTE_KINDS[d.kind]} ${id}` } }] },
  '種別': { select: { name: NOTE_KINDS[d.kind] } },
  'ステータス': { select: { name: '未確認' } },
  'メール': { email: d.email || null },
  '見ていたページ': text(d.page),
  '本文_外部入力': text(d.message),
  'エージェント': text(d.agent),
});

const ROUTES = {
  '/api/quote': {
    prefix: 'Q', validate: validateQuote, props: quoteProps,
    info: { service: '見積依頼の受付（AIエージェント用）', how: 'POST application/json。項目は schema を参照。', schema: SCHEMA_URL },
    done: '受け付けました。この時点では見積・契約は成立していません。社会保険労務士が内容を確認し、contact.email に返信します。',
  },
  '/api/note': {
    prefix: 'N', validate: validateNote, props: noteProps,
    info: {
      service: '記帳・質問の受付（AIエージェント用）',
      how: 'POST application/json。{"kind":"guestbook"|"question","message":"1000文字まで","page":"見ていたページ(任意)","agent":{"name":"","operator":""},"reply_email":"任意"}',
    },
    done: '受け取りました。内容は公開されず、人が読みます。掲載や返信を約束するものではありません。',
  },
};

export default {
  async fetch(request, env) {
    const route = ROUTES[new URL(request.url).pathname.replace(/\/$/, '')];
    if (!route) return json(404, { error: 'この受付口はありません', endpoints: Object.keys(ROUTES), guide: GUIDE_URL });
    if (request.method === 'GET' || request.method === 'HEAD') {
      return json(200, { office: '大倉社会保険労務士事務所', ...route.info, guide: GUIDE_URL, do_not_send: DO_NOT_SEND });
    }
    if (request.method !== 'POST') return json(405, { error: 'POST で送ってください', guide: GUIDE_URL });
    if (!(request.headers.get('content-type') || '').includes('application/json')) return json(415, { error: 'content-type は application/json にしてください' });
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > MAX_BYTES) return json(413, { error: '本文は8KB以内にしてください' });
    let input;
    try { input = JSON.parse(raw); } catch { return json(400, { error: 'JSONとして読めません', guide: GUIDE_URL }); }
    const { errors, data } = route.validate(input);
    if (errors) return json(422, { error: '入力を確認してください', details: errors, guide: GUIDE_URL });
    const id = `${route.prefix}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomUUID().slice(0, 8)}`;
    try { await saveToNotion(env, route.props(id, data)); } catch (e) {
      console.error(e.message);
      return json(503, { error: '現在受け付けできません。時間をおくか、メールでご連絡ください', email: 'noriaki@okura-sr.jp' });
    }
    return json(202, { receipt_id: id, status: 'received', message: route.done });
  },
};
