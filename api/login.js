const fs = require('fs'), path = require('path'), crypto = require('crypto');
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

async function redis(...cmds) {
  if (!URL_ || !TOKEN) return null;
  try {
    const r = await fetch(URL_ + '/pipeline', { method: 'POST', headers: { authorization: 'Bearer ' + TOKEN }, body: JSON.stringify(cmds) });
    return r.ok ? (await r.json()).map(x => x.result) : null;
  } catch (e) { console.error('redis', e.message); return null; }
}
const hash = s => crypto.createHash('sha256').update(String(s)).digest();
const same = (a, b) => !!b && crypto.timingSafeEqual(hash(a), hash(b));

// แถบปุ่มออกจากระบบ (ทุกคน) และประวัติการเข้าใช้ (แอดมิน)
function toolbar(logs) {
  const data = JSON.stringify(logs).replace(/</g, '\\u003c');
  return `<script>(()=>{const logs=${data};
const mk=(t,s,p)=>{const e=document.createElement(t);e.style.cssText=s;p.appendChild(e);return e;};
const bar=mk('div','position:fixed;right:6px;top:50px;z-index:20;display:flex;gap:4px;margin-top:44px',document.body);
const btn=(t,f)=>{const b=mk('button','padding:6px 10px;border:0;border-radius:8px;background:#2e9e3e;color:#fff',bar);b.textContent=t;b.onclick=f;};
btn('ออกจากระบบ',()=>{sessionStorage.removeItem('k');location.reload();});
if(!logs)return;
const box=mk('div','position:fixed;inset:140px 8px 8px;z-index:19;overflow:auto;background:var(--bg);color:var(--fg);border:1px solid #8886;border-radius:10px;padding:10px;display:none',document.body);
if(!logs.stored)mk('p','',box).textContent='ยังไม่ได้เชื่อมต่อฐานข้อมูล จึงยังไม่มีประวัติย้อนหลัง';
const tb=mk('table','border-collapse:collapse;width:100%',box);
const row=a=>{const tr=mk('tr','border-bottom:1px solid #8884',tb);a.forEach(x=>mk('td','padding:4px 6px',tr).textContent=x);};
row(['เวลา (ไทย)','ผู้ใช้','ผล','IP','พื้นที่โดยประมาณ','อุปกรณ์']);
logs.rows.forEach(l=>row([new Date(l.t).toLocaleString('th-TH',{timeZone:'Asia/Bangkok'}),l.u,l.ok?'สำเร็จ':'ไม่สำเร็จ',l.ip,l.geo,l.ua]));
btn('ประวัติเข้าใช้',()=>box.style.display=box.style.display==='none'?'block':'none');
})();</script>`;
}

module.exports = async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  const { u = '', p = '' } = req.body || {};
  const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '?').split(',')[0].trim();
  const failKey = 'fail:' + ip;
  const fails = await redis(['GET', failKey]);
  if (fails && Number(fails[0]) >= 10) return res.status(429).end();

  const role = u === 'admin' && same(p, process.env.ADMIN_PASSWORD) ? 'admin'
    : u === 'user' && same(p, process.env.USER_PASSWORD) ? 'user' : null;
  const entry = { t: new Date().toISOString(), u: String(u).slice(0, 40), ok: !!role, ip,
    geo: [req.headers['x-vercel-ip-city'], req.headers['x-vercel-ip-country']].filter(Boolean).join(', '),
    ua: String(req.headers['user-agent'] || '').slice(0, 160) };
  console.log('login', JSON.stringify(entry));
  await redis(['LPUSH', 'logins', JSON.stringify(entry)], ['LTRIM', 'logins', 0, 499]);
  if (!role) {
    await redis(['INCR', failKey], ['EXPIRE', failKey, 900]);
    return res.status(401).end();
  }

  const raw = fs.readFileSync(path.join(process.cwd(), 'content.enc'));
  const d = crypto.createDecipheriv('aes-256-gcm', Buffer.from(process.env.CONTENT_KEY || '', 'hex'), raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(-16));
  const html = Buffer.concat([d.update(raw.subarray(12, -16)), d.final()]).toString('utf8');
  let logs = null;
  if (role === 'admin') {
    const r = await redis(['LRANGE', 'logins', 0, 199]);
    logs = { stored: !!r, rows: r ? r[0].map(x => JSON.parse(x)) : [entry] };
  }
  const i = html.lastIndexOf('</body>');
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.status(200).send(html.slice(0, i) + toolbar(logs) + html.slice(i));
};
