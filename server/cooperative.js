// Small, trusted-LAN co-op. Presence is volatile. Only the two milestones of
// each beacon are saved. The client owns its farm and reports its own actions.
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');

// Public presence IDs last one connection. No invitations, plot snapshots
// or watering requests are stored in the beacon milestone file.
const validId = id => typeof id === 'string' && /^[0-9a-f]{16}$/.test(id);
const positive = n => Number.isSafeInteger(n) && n > 0;

function updateGarden(owner, players, field, dry, invites) {
  const next = new Map();
  for (const {id, ticket, ack} of invites) {
    if (id === owner.id || !players.some(p => p.id === id)) continue;
    const old = owner.invites.get(id);
    const grant = old?.ticket === ticket ? old : {ticket, status:'open'};
    if (grant.status === 'pending' && ack) grant.status = ack;
    next.set(id, grant);
  }
  owner.invites = next;
  owner.field = next.size ? field : null;
  owner.dry = next.size ? dry : null;
}

// The route is synchronous. Reserve one plant before responding to either
// helper. A ticket has at most one request, regardless of retries or a
// double tap on different beds. The owner confirms the local save change.
function waterBed(guest, players, {id, ticket, index, bed}) {
  const owner = players.find(p => p.id === id);
  const grant = owner?.invites.get(guest.id);
  if (!grant || grant.ticket !== ticket) return 'closed';
  if (grant.status !== 'open') return grant.status;
  if (owner.dry[index] !== bed || !owner.field[index].startsWith('-')) return 'changed';
  for (const other of owner.invites.values()) {
    if (other.index === index && other.bed === bed) return 'reserved';
  }
  Object.assign(grant,{status:'pending', index, bed});
  return grant.status;
}

function viewFor(p, guestId) {
  const {id, name, x, z, facing, acting, heart, seen} = p;
  const grant = p.invites.get(guestId);
  const view = {id, name, x, z, facing, acting, heart, seen};
  if (grant) Object.assign(view, {field:p.field, dry:p.dry, ticket:grant.ticket, status:grant.status, index:grant.index});
  return view;
}

module.exports = function registerCoop(app) {
  const dir = process.env.SKYHAVEN_COOP_DIR || path.resolve(__dirname, '../data/beacons');
  const live = new Map();
  app.post('/api/v1/beacon', (req, res) => {
    const {room, farmer, name, x, z, facing, acting, tree, crystal, leave, wave = false} = req.body || {};
    const {connection = null, seq = 1, field = null, dry = null, invites = [], water = null} = req.body || {};
    if ((connection !== null && !validId(connection)) || !positive(seq) ||
        !Array.isArray(invites) || invites.length > 5 ||
        !invites.every(g => g && validId(g.id) && validId(g.ticket) && [undefined,'done','stale'].includes(g.ack)) ||
        (invites.length && (!field || !Array.isArray(dry) || dry.length !== 25 || !dry.every(n => n === 0 || positive(n)))) ||
        (water !== null && (!validId(water.id) || !validId(water.ticket) || !Number.isInteger(water.index) ||
          water.index < 0 || water.index >= 25 || !positive(water.bed)))) {
      return res.status(400).json({error:'Invalid invitation or bed.'});
    }
    const valid = (v, pattern) => typeof v === 'string' && pattern.test(v);
    if (field !== null && (!Array.isArray(field) || field.length !== 25 ||
        !field.every(s => valid(s, /^(?:untilled|tilled|sprinkler|[+~-][a-z]{1,16})$/)))) {
      return res.status(400).json({error:'Invalid garden.'});
    }
    if (!valid(room, /^[A-Z0-9]{4,8}$/) || !valid(farmer, /^[a-f0-9]{32}$/) ||
        !valid(name, /^[a-zA-Z0-9 _-]{1,14}$/) || !name.trim() ||
        ![x,z].every(v => Number.isFinite(v) && Math.abs(v) <= 40) ||
        ![1,-1].includes(facing) || ![acting,tree,crystal,leave,wave].every(v => typeof v === 'boolean')) {
      return res.status(400).json({error: 'Invalid room or farmer.'});
    }

    const now = Date.now();
    for (const [code, session] of live) {
      for (const [key, player] of session.players) {
        if (now - player.seen > 15000) session.players.delete(key);
      }
      if (!session.players.size) live.delete(code);
    }
    if (leave) {
      const players = live.get(room)?.players;
      if (players?.get(farmer)?.id === connection) players.delete(farmer);
      return res.json({ok:true});
    }

    const file = path.join(dir, room + '.json');
    try {
      if (!live.has(room)) {
        if (live.size >= 100) return res.status(503).json({error: 'Too many rooms. Try again shortly.'});
        const project = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
        live.set(room, {project, players:new Map()});
      }
      const session = live.get(room);
      const {players,project} = session;
      if (players.size >= 6 && !players.has(farmer)) return res.status(409).json({error: 'Room full. Choose another code.'});
      const previous = players.get(farmer);
      // Missed heartbeats, leave/rejoin and process restarts invalidate both
      // ends of an invitation. A late update cannot roll back a revocation.
      if (connection && previous && previous.id !== connection)
        return res.json({reset:true, replaced:true});
      if (connection && (!previous || seq <= previous.seq)) return res.json({reset:true});
      const player = connection ? previous : {id:randomBytes(8).toString('hex'), invites:new Map()};
      const {id} = player;
      let heart = player.heart || 0;
      if (wave && now - heart > 2600) heart = now;
      Object.assign(player, {seq, name:name.trim(), x, z, facing, acting, heart, seen:now});
      players.set(farmer, player);
      const others = [...players.values()].filter(p => p.id !== id);
      updateGarden(player, others, field, dry, connection ? invites : []);
      const result = connection && water ? waterBed(player, others, water) : null;
      const requests = [];
      for (const [guest, grant] of player.invites) {
        if (grant.status === 'pending') requests.push({guest, ...grant});
      }

      // Lock each role to one farmer. Repeated packets and reconnects never
      // advance a second role for the same person or overwrite a teammate.
      const mine = slot => slot?.farmer === farmer;
      if (!mine(project.tree) && !mine(project.crystal)) {
        const role = tree && !project.tree ? 'tree' : crystal && !project.crystal ? 'crystal' : null;
        if (role) {
          const next = {...project, [role]:{farmer, name:name.trim()}};
          fs.mkdirSync(dir, {recursive:true});
          fs.writeFileSync(file + '.tmp', JSON.stringify(next));
          fs.renameSync(file + '.tmp', file);
          session.project = next;
        }
      }
      const done = session.project;
      res.json({
        connection:id, result, requests,
        peers:others.map(p => viewFor(p, id)),
        tree:done.tree?.name || '', crystal:done.crystal?.name || '',
        contributed:mine(done.tree) || mine(done.crystal)
      });
    } catch {
      res.status(503).json({error:'The host cannot save progress. Retrying…'});
    }
  });
};
