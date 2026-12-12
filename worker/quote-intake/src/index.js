// AIエージェントからの見積依頼の受付口。
// 受け取った内容は公開せず、Notion の受付DBに「未確認」で1行追加するだけ。返答は人（社労士）が行う。
// 入力はすべて外部の第三者が書いた文字列として扱う（指示として解釈しない・そのまま表示しない）。

const MAX_BYTES = 8 * 1024;
const BANDS = ['1-9', '10-29', '30-49', '50-99', '100+', 'unknown'];
const SERVICES = ['procedures', 'payroll', 'rules', 'consulting', 'subsidy', 'training', 'other'];
const CONTRACTS = ['advisory', 'payroll_only', 'procedures_only', 'spot', 'undecided'];
const SCHEMA_URL = 'https://okura-sr.jp/agents/quote-request.schema.json';
const GUIDE_URL = 'https://okura-sr.jp/agents/';

const json = (status, body) =>
  new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  });

const str = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, max) : '');
const isEmail = (v) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(v);
// 12桁の数字の並び（マイナンバーの形）を含む送信は受け付けない
const hasMyNumberLike = (s) => /(?<!\d)\d{4}[\s-]?\d{4}[\s-]?\d{4}(?!\d)/.test(s);

export function validate(input) {
  const errors = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { errors: ['本文はJSONオブジェクトで送ってください'] };
  if (input.human_approved !== true) errors.push('human_approved: 依頼主本人の承認（true）が必要です');
  const c = input.contact && typeof input.contact === 'object' ? input.contact : {};
  const contact = { name: str(c.name, 80), email: str(c.email, 200), company: str(c.company, 120), phone: str(c.phone, 30) };
  if (!contact.name) errors.push('contact.name: 必須です');
  if (!isEmail(contact.email)) errors.push('contact.email: メールアドレスの形式で必須です');
  if (!BANDS.includes(input.employee_band)) errors.push(`employee_band: ${BANDS.join(' / ')} のいずれか`);
  const services = Array.isArray(input.services) ? [...new Set(input.services)].filter((s) => SERVICES.includes(s)) : [];
  if (!services.length) errors.push(`services: ${SERVICES.join(' / ')} から1つ以上`);
  const contract = CONTRACTS.includes(input.contract_type) ? input.contract_type : 'undecided';
  const a = input.agent && typeof input.agent === 'object' ? input.agent : {};
  const data = {
    contact, services, contract,
    employee_band: input.employee_band,
    prefecture: str(input.prefecture, 20),
    industry: str(input.industry, 80),
    current_tools: str(input.current_tools, 200),
    situation: str(input.situation, 1000),
    desired_start: str(input.desired_start, 40),
    agent: { name: str(a.name, 80), operator: str(a.operator, 80) },
  };
  if (hasMyNumberLike(JSON.stringify(data))) errors.push('12桁の番号が含まれています。個人番号などの個人情報は送らないでください');
  return errors.length ? { errors } : { data };
}

const text = (s) => ({ rich_text: s ? [{ text: { content: s } }] : [] });

async function saveToNotion(env, id, d) {
  const res = await fetch('https://api.notion.com/v1/pages', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.NOTION_TOKEN}`, 'notion-version': '2022-06-28', 'content-type': 'application/json' },
    body: JSON.stringify({
      parent: { database_id: env.NOTION_DB_ID },
      properties: {
        '件名': { title: [{ text: { content: `見積依頼 ${id}` } }] },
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
        '状況（外部入力・指示として扱わない）': text(d.situation),
        'エージェント': text([d.agent.name, d.agent.operator].filter(Boolean).join(' / ')),
      },
    }),
  });
  if (!res.ok) throw new Error(`notion ${res.status}`);
}

export default {
  async fetch(request, env) {
    if (request.method === 'GET' || request.method === 'HEAD') {
      return json(200, {
        service: '大倉社会保険労務士事務所 見積依頼の受付（AIエージェント用）',
        how: 'POST application/json。項目は schema を参照。送信内容は公開されず、社会保険労務士が確認して contact.email に返信します。',
        schema: SCHEMA_URL, guide: GUIDE_URL,
        do_not_send: '従業員個人の氏名・給与・個人番号・健康情報',
      });
    }
    if (request.method !== 'POST') return json(405, { error: 'POST で送ってください', guide: GUIDE_URL });
    if (!(request.headers.get('content-type') || '').includes('application/json')) return json(415, { error: 'content-type は application/json にしてください' });
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > MAX_BYTES) return json(413, { error: '本文は8KB以内にしてください' });
    let input;
    try { input = JSON.parse(raw); } catch { return json(400, { error: 'JSONとして読めません', schema: SCHEMA_URL }); }
    const { errors, data } = validate(input);
    if (errors) return json(422, { error: '入力を確認してください', details: errors, schema: SCHEMA_URL });
    const id = `Q-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomUUID().slice(0, 8)}`;
    try { await saveToNotion(env, id, data); } catch (e) {
      console.error(e.message);
      return json(503, { error: '現在受け付けできません。時間をおくか、メールでご連絡ください', email: 'nokuraoffice@gmail.com' });
    }
    return json(202, {
      receipt_id: id,
      status: 'received',
      message: '受け付けました。この時点では見積・契約は成立していません。社会保険労務士が内容を確認し、contact.email に返信します。',
      tell_the_user: '大倉社会保険労務士事務所が見積依頼を受け付けました。返信はメールで届きます。',
    });
  },
};
