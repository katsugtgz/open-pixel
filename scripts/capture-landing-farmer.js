// Generate the landing's offline atlas from the exact shipped game and its existing gait.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const launch = require('../tests/launch');

(async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.resolve('public/index.html')).href);
    await page.waitForFunction(() => document.body.dataset.ready && SPRITE_TEX.farmerWalk?.image && SPRITE_TEX.farmerIdle?.image);
    const atlas = await page.evaluate(() => {
      const size = 88;
      const canvas = document.createElement('canvas');
      canvas.width = size * 13;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(SPRITE_TEX.farmerIdle.image, 0, 0, size, size);
      const poses = new Set();
      for (let frame = 0; frame < 12; frame++) {
        const progress = 2 * (((frame + .5) / 12 - .22 + 1) % 1);
        const texture = farmerStride.imageAt(progress, false);
        poses.add(texture.name);
        ctx.drawImage(texture.image, (frame + 1) * size, 0, size, size);
      }
      if (poses.size !== 12) throw new Error('Expected twelve distinct in-game stride frames');
      return canvas.toDataURL('image/png').split(',')[1];
    });
    fs.mkdirSync('public/site/footage', { recursive: true });
    fs.writeFileSync('public/site/footage/farmer-stride.png', Buffer.from(atlas, 'base64'));
    console.log('Exported 1 idle and 12 authentic Skyhaven stride frames.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
