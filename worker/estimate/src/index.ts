// Cloudflare Worker の入口。送信回数の上限は Durable Object で数える。
import { DurableObject } from 'cloudflare:workers';
import { handle, type Env as Base } from './handler.ts';

interface Env extends Base {
  LIMITS: DurableObjectNamespace<Limits>;
  CHAT_PER_10MIN: string; CHAT_PER_DAY: string; CHAT_PER_MONTH: string; API_PER_MIN: string;
}

// 接続元（IPアドレス）は、そのままの形では残さない。変換した値で数え、期間が過ぎたら、変換に使った値（salt）も一緒に消す。
export class Limits extends DurableObject<Env> {
  private async count(key: string, max: number, ttl: number): Promise<boolean> {
    const now = Date.now();
    const cur = await this.ctx.storage.get<{ n: number; until: number }>(key);
    const v = cur && cur.until > now ? cur : { n: 0, until: now + ttl };
    if (v.n >= max) return false;
    v.n += 1;
    await this.ctx.storage.put(key, v);
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(now + 10 * 60_000);
    return true;
  }
  private async hash(ip: string): Promise<string> {
    let salt = await this.ctx.storage.get<string>('salt');
    if (!salt) { salt = crypto.randomUUID(); await this.ctx.storage.put('salt', salt); }
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ip));
    return [...new Uint8Array(d).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  async take(kind: 'api' | 'chat', ip: string): Promise<{ ok: boolean; reason?: 'ip' | 'total' }> {
    const h = await this.hash(ip);
    if (kind === 'api') return (await this.count(`t:api:${h}`, Number(this.env.API_PER_MIN), 60_000)) ? { ok: true } : { ok: false, reason: 'ip' };
    if (!(await this.count(`t:chat:${h}`, Number(this.env.CHAT_PER_10MIN), 10 * 60_000))) return { ok: false, reason: 'ip' };
    const day = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10); // 日本時間
    if (!(await this.count(`t:day:${day}`, Number(this.env.CHAT_PER_DAY), 2 * 86400_000))) return { ok: false, reason: 'total' };
    if (!(await this.count(`t:month:${day.slice(0, 7)}`, Number(this.env.CHAT_PER_MONTH), 32 * 86400_000))) return { ok: false, reason: 'total' };
    return { ok: true };
  }
  async alarm() {
    const all = await this.ctx.storage.list<{ until: number }>({ prefix: 't:' });
    const old = [...all].filter(([, v]) => v.until <= Date.now()).map(([k]) => k);
    for (let i = 0; i < old.length; i += 128) await this.ctx.storage.delete(old.slice(i, i + 128));
    const live = [...all].filter(([k, v]) => v.until > Date.now() && /^t:(api|chat):/.test(k));
    if (!live.length) await this.ctx.storage.delete('salt');
    if (all.size > old.length) await this.ctx.storage.setAlarm(Date.now() + 10 * 60_000);
  }
}

export default {
  fetch(request: Request, env: Env) {
    return handle(request, env, { take: (kind, ip) => env.LIMITS.get(env.LIMITS.idFromName('all')).take(kind, ip) });
  },
};
