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
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      for (let i = 0; i < 6; i++) {
        const raw = await redis(['GET', key]);
        let out;
        try { out = apply(raw ? JSON.parse(raw) : fresh(), body); }
        catch (e) { return res.status(400).json({ error: e.message }); }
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
