const assert = require('node:assert/strict');

const REST_TICK_MS = 12000;

// Verify only actual passive recoveries, not a broad allowance based on
// elapsed test time. A spend, grant, or clock rewrite outside a recovery fails.
function assertPassiveEnergyReceipt({ before, recoveries, after }, message) {
  let current = before;
  for (const recovery of recoveries) {
    assert.deepEqual(recovery.before, current, message + ': state changed before passive recovery');
    const { energy, restAt, cap } = current;
    assert(restAt > 0 && recovery.now >= restAt + REST_TICK_MS, message + ': recovery was not due');
    const gain = Math.floor((recovery.now - restAt) / REST_TICK_MS);
    const nextEnergy = Math.min(cap, energy + gain);
    const expected = { energy: nextEnergy, restAt: nextEnergy === cap ? 0 : restAt + gain * REST_TICK_MS, cap };
    assert.deepEqual(recovery.after, expected, message + ': incorrect passive recovery');
    current = recovery.after;
  }
  assert.deepEqual(after, current, message + ': energy or recovery clock changed outside passive recovery');
}

async function assertNoWorkEnergyChange(page, action, message) {
  await page.evaluate(() => {
    const original = economy.recover;
    const read = () => ({
      energy: state.village.energy, restAt: state.village.restAt, cap: economy.maxEnergy(state.village)
    });
    const before = read();
    const recoveries = [];
    economy.recover = function (village, now) {
      if (village !== state.village) return original.apply(this, arguments);
      const prior = read();
      const result = original.apply(this, arguments);
      const next = read();
      if (next.energy !== prior.energy || next.restAt !== prior.restAt)
        recoveries.push({ before: prior, after: next, now });
      return result;
    };
    window.__finishResourceEnergyWitness = () => {
      economy.recover = original;
      delete window.__finishResourceEnergyWitness;
      return { before, recoveries, after: read() };
    };
  });
  let receipt;
  try {
    await action();
  } finally {
    receipt = await page.evaluate(() => window.__finishResourceEnergyWitness());
  }
  assertPassiveEnergyReceipt(receipt, message);
  return receipt;
}

module.exports = { assertNoWorkEnergyChange, assertPassiveEnergyReceipt };
