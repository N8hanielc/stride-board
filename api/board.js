// GET  /api/board?id=main          -> { board }
// POST /api/board?id=main {op,...}  -> { board, id? }
// Storage: Upstash Redis (add it in Vercel → Storage; env vars are set for you).
const { apply, fresh } = require('../ops.js');

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

async function redis(cmd) {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}

// Write only if nobody else changed the board since we read it.
const CAS = `local c = redis.call('GET', KEYS[1])
if (c == false and ARGV[1] == '') or c == ARGV[1] then redis.call('SET', KEYS[1], ARGV[2]) return 1 end
return 0`;

// Read the JSON body whether Vercel pre-parsed it, handed us a string/Buffer, or left the stream unread.
async function readBody(req) {
  let b;
  try { b = req.body; } catch { b = undefined; }
  if (b && typeof b === 'object' && !Buffer.isBuffer(b)) return b;
  if (Buffer.isBuffer(b)) b = b.toString('utf8');
  if (typeof b !== 'string' || !b) {
    const chunks = [];
    try { for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)); } catch {}
    if (chunks.length) b = Buffer.concat(chunks).toString('utf8');
  }
  if (!b) return {};
  try { return JSON.parse(b); } catch { return {}; }
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!URL_ || !TOKEN) {
    return res.status(500).json({ error: 'Database not connected yet. In Vercel: Storage → add Upstash Redis → redeploy.' });
  }
  const id = String(req.query.id || 'main').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40) || 'main';
  const key = 'stride:' + id;

  try {
    if (req.method === 'GET') {
      const raw = await redis(['GET', key]);
      return res.status(200).json({ board: raw ? JSON.parse(raw) : fresh() });
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      for (let i = 0; i < 6; i++) {
        const raw = await redis(['GET', key]);
        let out;
        try { out = apply(raw ? JSON.parse(raw) : fresh(), body); }
        catch (e) {
          console.log('rejected', JSON.stringify({ error: e.message, op: body.op, keys: Object.keys(body), ct: req.headers['content-type'] }));
          return res.status(400).json({ error: e.message });
        }
        const ok = await redis(['EVAL', CAS, '1', key, raw || '', JSON.stringify(out.board)]);
        if (ok === 1) return res.status(200).json(out);
      }
      return res.status(409).json({ error: 'Busy — try again' });
    }
    res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    res.status(500).json({ error: 'Server error: ' + e.message });
  }
};
