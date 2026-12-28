'use strict';
const assert = require('node:assert/strict');

async function trustedNext(page, press) {
  await page.evaluate(() => {
    const button = document.getElementById('npcDialogueNext');
    const modal = document.getElementById('npcDialogueModal');
    let receipt;
    const capture = event => {
      receipt = {
        trusted: event.isTrusted, line: modal.dataset.line, typing: modal.dataset.typing,
        visible: document.getElementById('npcDialogueLine').textContent,
        announced: document.getElementById('npcDialogueAnnouncement').textContent
      };
    };
    button.addEventListener('click', capture, { capture: true, once: true });
    window.__finishDialogueNextWitness = () => {
      button.removeEventListener('click', capture, true);
      delete window.__finishDialogueNextWitness;
      return receipt;
    };
  });
  let receipt;
  try {
    await press('#npcDialogueNext');
  } finally {
    receipt = await page.evaluate(() => window.__finishDialogueNextWitness());
  }
  assert.equal(receipt?.trusted, true, 'Use the visible Next button with a trusted gesture');
  return receipt;
}

async function finishLines(page, dialog, count, press) {
  for (let line = 0; line < count; line++) {
    const current = dialog.and(page.locator('[data-line="' + line + '"]'));
    await current.waitFor();
    let pressReceipt = await trustedNext(page, press);
    if (pressReceipt.typing === 'true') {
      assert.equal(pressReceipt.line, String(line));
      assert(await current.isVisible(), 'A Next gesture during typing reveals, never advances');
      const visible = await page.locator('#npcDialogueLine').textContent();
      assert.equal(visible, pressReceipt.announced, 'Reveal must display the full native line');
      pressReceipt = await trustedNext(page, press);
    }
    assert.equal(pressReceipt.line, String(line));
    assert.equal(pressReceipt.typing, 'false', 'Advance requires a separate gesture after the full line');
    assert(pressReceipt.visible.trim(), 'Advance must follow a visible nonempty line');
    assert.equal(pressReceipt.visible, pressReceipt.announced, 'Advance cannot skip an incomplete line');
    if (line + 1 < count) await dialog.and(page.locator('[data-line="' + (line + 1) + '"]')).waitFor();
    else await dialog.waitFor({ state: 'hidden' });
  }
}

async function finishNpcDialogue(page, press=sel=>page.locator(sel).click()) {
  await finishLines(page, page.locator('#npcDialogueModal[open][data-mode=intro]'), 3, press);
  await page.locator('#villageModal[data-speaker]').waitFor();
  await page.waitForFunction(()=>!document.querySelector('#marketContent').inert);
}
async function finishDeliveryDialogue(page, press=sel=>page.locator(sel).click()) {
  const receipt=page.locator('#npcDialogueModal[open][data-mode=delivery]');
  await receipt.waitFor({timeout:6000});
  const count=Number((await page.locator('#npcDialogueCount').innerText()).split('/')[1]);
  if(![2,3].includes(count))throw Error('Expected 2–3 delivery pages; got '+count);
  await finishLines(page, receipt, count, press);
  await page.waitForFunction(()=>!document.querySelector('#marketContent').inert);
}
module.exports={finishNpcDialogue,finishDeliveryDialogue};
