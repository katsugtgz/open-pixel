// Small, trusted-LAN co-op. Presence is volatile. Only the two milestones of
// each beacon are saved. The client owns its farm and reports its own actions.
const fs = require('node:fs');
const path = require('node:path');

module.exports = function registerCoop(app) {
  const dir = process.env.SKYHAVEN_COOP_DIR || path.resolve(__dirname, '../data/beacons');
  const live = new Map();
  let nextId = 0;
  app.post('/api/v1/beacon', (req, res) => {
    const {room, farmer, name, x, z, facing, acting, tree, crystal, leave, wave = false} = req.body || {};
    const {field = null} = req.body || {};
    const valid = (v, pattern) => typeof v === 'string' && pattern.test(v);
    if (field !== null && (!Array.isArray(field) || field.length !== 25 ||
        !field.every(s => valid(s, /^(?:untilled|tilled|sprinkler|[+-][a-z]{1,16})$/)))) {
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
      live.get(room)?.players.delete(farmer);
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
      const id = previous?.id || ++nextId;
      let heart = previous?.heart || 0;
      if (wave && now - heart > 2600) heart = now;
      players.set(farmer, {id, name:name.trim(), x, z, facing, acting, heart, field, seen:now});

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
        peers:[...players.values()].filter(p=>p.id !== id),
        tree:done.tree?.name || '', crystal:done.crystal?.name || '',
        contributed:mine(done.tree) || mine(done.crystal)
      });
    } catch {
      res.status(503).json({error:'The host cannot save progress. Retrying…'});
    }
  });
};
