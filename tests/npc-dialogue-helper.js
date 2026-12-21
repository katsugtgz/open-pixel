'use strict';
async function finishNpcDialogue(page, press=sel=>page.locator(sel).click()) {
  // These suites verify quest/market plumbing after the cinematic. Let each
  // line finish in real time and use the visible choice, never skip through JS.
  for(let line=0;line<3;line++){
    await page.locator('#npcDialogueModal[open][data-line="'+line+'"][data-typing=false]').waitFor();
    await press('#npcDialogueNext');
  }
  await page.locator('#villageModal[data-speaker]').waitFor();
  await page.waitForFunction(()=>!document.querySelector('#marketContent').inert);
}
async function finishDeliveryDialogue(page, press=sel=>page.locator(sel).click()) {
  const receipt=page.locator('#npcDialogueModal[open][data-mode=delivery]');
  await receipt.waitFor({timeout:6000});
  const count=Number((await page.locator('#npcDialogueCount').innerText()).split('/')[1]);
  if(![2,3].includes(count))throw Error('Expected 2–3 delivery pages; got '+count);
  for(let line=0;line<count;line++){
    await receipt.and(page.locator('[data-line="'+line+'"][data-typing=false]')).waitFor();
    await press('#npcDialogueNext');
  }
  await receipt.waitFor({state:'hidden'});
  await page.waitForFunction(()=>!document.querySelector('#marketContent').inert);
}
module.exports={finishNpcDialogue,finishDeliveryDialogue};
