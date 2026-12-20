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
module.exports={finishNpcDialogue};
