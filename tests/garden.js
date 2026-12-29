// Exercise simultaneous requests and reconnects using independent, ephemeral
// Express hosts. Both hosts use the same temporary beacon milestone directory.
const assert = require('node:assert/strict');
const express = require('express');
const {once} = require('node:events');
const register = require('../server/cooperative');

module.exports = async function checkGarden() {
  let host, url;
  async function start() {
    const app = express();
    app.use(express.json({limit:'2kb'}));
    register(app);
    host = app.listen(0,'127.0.0.1');
    await once(host,'listening');
    url = 'http://127.0.0.1:'+host.address().port+'/api/v1/beacon';
  }
  const farmer = (name,id) => ({
    name, farmer:id.repeat(32), room:'HARBOR', x:0, z:0, facing:1,
    tree:false, crystal:false, leave:false, acting:false, seq:0
  });
  const poll = async (p, fields={}) => {
    p.seq++;
    const response = await fetch(url,{method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...p,...fields})});
    assert.equal(response.status,200);
    const data = await response.json();
    if (data.connection) p.connection = data.connection;
    return data;
  };
  const owner = farmer('Aster','1');
  const guests = [farmer('Briar','2'), farmer('Cedar','3')];
  try {
    await start();
    await poll(owner,{tree:true});
    for (const guest of guests) await poll(guest);
    const invites = guests.map((g,i)=>({id:g.connection,ticket:String(i).repeat(16)}));
    const field = Array(25).fill('-wheat');
    const dry = field.map((_, i)=>i+1);
    const share = {field,dry,invites};
    const water = i => ({water:{id:owner.connection, ticket:invites[i].ticket, index:0, bed:1}});
    await poll(owner,{...share,invites:invites.slice(0,1)});
    const privateView = await poll(guests[1],water(1));
    assert.equal(privateView.result,'closed');
    assert(privateView.peers.every(p=>!p.field && !p.ticket && !p.dry));
    await poll(owner,share);
    const race = await Promise.all(guests.map((g,i)=>poll(g,water(i))));
    assert.deepEqual(race.map(r=>r.result).sort(),['pending','reserved']);
    const won = race.findIndex(r=>r.result==='pending');
    const retry = water(won);
    assert.equal((await poll(guests[won],retry)).result,'pending');
    assert.equal((await poll(guests[won],{...retry,seq:guests[won].seq})).reset,true);
    const pending = await poll(owner,share);
    assert.equal(pending.requests.length,1);
    assert.equal(pending.requests[0].guest,guests[won].connection);
    // Loss of one response must not duplicate the action on a later poll.
    assert.deepEqual((await poll(owner,share)).requests,pending.requests);
    invites[won].ack='done';
    field[0]='~wheat';
    dry[0]=0;
    assert.deepEqual((await poll(owner,share)).requests,[]);
    assert.equal((await poll(guests[won],retry)).result,'done');
    const different = {water:{...retry.water, index:1, bed:2}};
    assert.equal((await poll(guests[won],different)).result,'done');
    const other = 1-won;
    assert.equal((await poll(guests[other],water(other))).result,'changed');
    assert.equal((await poll(guests[other],{water:{...water(other).water,index:1,bed:2}})).result,'pending');
    // Revoke while the second helper's command is in transit.
    assert.deepEqual((await poll(owner)).requests,[]);
    assert.equal((await poll(owner,{...share,seq:owner.seq-1})).reset,true);
    assert.equal((await poll(guests[won],retry)).result,'closed');
    invites[won] = {id:guests[won].connection,ticket:'b'.repeat(16)};
    await poll(owner,{...share, invites:[invites[won]]});
    assert.equal((await poll(guests[won],retry)).result,'closed');
    const stale = {water:{id:owner.connection,ticket:invites[won].ticket,index:1,bed:2}};
    assert.equal((await poll(guests[won],stale)).result,'pending');
    // A helper leaving before the owner has acknowledged the action
    // cancels it. Rejoining under the same name needs a fresh invitation.
    await poll(guests[won],{leave:true});
    delete guests[won].connection;
    assert((await poll(guests[won])).peers.every(p=>!p.field));
    assert.deepEqual((await poll(owner,share)).requests,[]);
    invites[won] = {id:guests[won].connection, ticket:'c'.repeat(16)};
    await poll(owner,share);
    stale.water.ticket = invites[won].ticket;
    assert.equal((await poll(guests[won],stale)).result,'pending');
    host.close();
    await start();
    assert.equal((await poll(owner,share)).reset,true);
    assert.equal((await poll(guests[won],stale)).reset,true);
    delete owner.connection;
    delete guests[won].connection;
    const rejoined = await poll(owner,share);
    assert.equal(rejoined.tree,'Aster');
    assert.deepEqual(rejoined.requests,[]);
    assert((await poll(guests[won])).peers.every(p=>!p.field));
    assert.equal((await poll(guests[won],stale)).result,'closed');
    console.log('Garden invitations, two helpers, deduplication, stale crops, revocation, dropped response and host restart OK');
  } finally {
    host?.close();
  }
};
