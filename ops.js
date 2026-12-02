// Shared board logic — used by the browser (preview mode) and by /api/board.js
(function (root) {
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => ymd(new Date());
  const uid = () => Math.random().toString(36).slice(2, 10);
  const clean = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

  function fresh() {
    const n = new Date();
    return {
      title: `${MONTHS[n.getMonth()]} Miles`,
      goal: 50,
      unit: 'mi',
      endsOn: ymd(new Date(n.getFullYear(), n.getMonth() + 1, 0)),
      members: [],
      logs: [],
    };
  }

  function apply(board, op) {
    const b = board || fresh();
    op = op || {};
    switch (op.op) {
      case 'join': {
        const name = clean(op.name, 24);
        if (!name) throw new Error('Add your name first');
        const existing = b.members.find((m) => m.name.toLowerCase() === name.toLowerCase());
        if (existing) return { board: b, id: existing.id };
        if (b.members.length >= 30) throw new Error('This board is full');
        const m = { id: uid(), name };
        b.members.push(m);
        return { board: b, id: m.id };
      }
      case 'log': {
        const a = Math.round(Number(op.amount) * 100) / 100;
        if (!(a > 0 && a <= 500)) throw new Error('Enter a distance');
        if (!b.members.some((m) => m.id === op.member)) throw new Error('Pick who ran');
        b.logs.push({ id: uid(), m: op.member, a, d: isDate(op.date) ? op.date : today(), t: Date.now() });
        if (b.logs.length > 5000) b.logs.splice(0, b.logs.length - 5000);
        break;
      }
      case 'unlog':
        b.logs = b.logs.filter((l) => l.id !== op.id);
        break;
      case 'settings': {
        const t = clean(op.title, 40); if (t) b.title = t;
        const g = Number(op.goal); if (g > 0 && g <= 100000) b.goal = Math.round(g * 100) / 100;
        const u = clean(op.unit, 8); if (u) b.unit = u;
        if (isDate(op.endsOn)) b.endsOn = op.endsOn;
        break;
      }
      case 'remove':
        b.members = b.members.filter((m) => m.id !== op.member);
        b.logs = b.logs.filter((l) => l.m !== op.member);
        break;
      default:
        throw new Error('Unknown action');
    }
    return { board: b };
  }

  const api = { fresh, apply, today };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.StrideOps = api;
})(this);
