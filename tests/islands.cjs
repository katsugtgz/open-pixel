// Route audit plus an offline playthrough using the same browser actions as an agent.
const assert = require('node:assert/strict');
const { session } = require('./play');

function auditRoutes() {
  const points = [
    [farmerObj.x, farmerObj.z],
    ...worldNodes.map(n => [n.x - .5, n.z + .5]),
    ...oreNodes.map(n => [n.x - .78, n.z + .5]),
    ...choppableTrees.map(n => [n.x - .78, n.z + .5]),
    ...plots.map(n => [n.x - .58, n.z + .42])
  ];
  let routes = 0, legs = 0;
  for (const [fx, fz] of points) {
    if (!isWalkable(fx, fz)) continue;
    for (const [tx, tz] of points) {
      // Cloudroot is a separate physical destination reached only by trail lift.
      if(cloudroot.inWorld(fx)!==cloudroot.inWorld(tx)){
        if(computeSafeWaypoints(fx,fz,tx,tz).length)throw Error("Unintended cross-world footpath");
        continue;
      }
      const path = computeSafeWaypoints(fx, fz, tx, tz);
      if (!path.length) throw Error('No route from '+[fx, fz]+' to '+[tx, tz]);
      let x = fx, z = fz;
      for (const step of path) {
        for (let j = 1; j <= 100; j++) {
          const u = x + (step.x - x) * j/100;
          const v = z + (step.z - z) * j/100;
          if (!isWalkable(u, v)) throw Error('Collision at '+[u, v]+' on route '+[fx, fz, tx, tz]);
        }
        x = step.x;
        z = step.z;
        legs++;
      }
      if (Math.hypot(x - tx, z - tz) > 2.4) throw Error('Route ends too far away');
      routes++;
    }
  }
  return { routes, legs };
}

session(async ({ page, act, snapshot }) => {
  console.log('Verified walkable paths', await page.evaluate(auditRoutes));
  const start = await snapshot();
  const islands = ['quarry', 'orchard', 'bay'];
  for (const [i, island] of islands.entries()) {
    const key = 'relic:'+i;
    await act(['camera', island]);
    const result = await act(['hit', key]);
    assert.equal(result.targets[key].ready, false);
    assert.equal(result.harvested, start.harvested + i + 1);
    assert.equal(result.ore, start.ore + (i === 2 ? 2 : 0));
    assert.equal(result.gold, start.gold + [20, 40, 135][i] + (result.level - start.level)*35);
  }
  const reloaded = await act(['reload']);
  const tomorrow = await act(['click', '#btnNextDay']);
  assert.equal(tomorrow.day, start.day+1);
  for (const i of islands.keys()) {
    const key = 'relic:'+i;
    assert.equal(reloaded.targets[key].ready, false);
    assert.equal(tomorrow.targets[key].ready, true);
  }
  await act(['camera', 'atlas']);
  const home = await act(["click", "[data-pin=iso]"]);
  assert.equal(home.camera, "Overview");
  console.log('All three treasures, completion bonus, persistence and daily reset passed');
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
