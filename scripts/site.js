const fs = require('node:fs');
const path = require('node:path');
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const LandingPage = require('../src/landing-page');
process.chdir(path.join(__dirname,'..'));
const branch = process.env.VERCEL_GIT_COMMIT_REF || 'release/skyhaven-7';
const ref = branch === 'main' ? 'main' : 'release/skyhaven-7';
const repo = 'https://github.com/katsugtgz/open-pixel';
fs.mkdirSync('dist/game',{recursive:true});
fs.cpSync('public/site','dist',{recursive:true});
fs.copyFileSync('public/index.html','dist/game/index.html');
fs.copyFileSync('assets/sprites/popberry.png','dist/berry.png');
for(const font of ['pixelify-sans','nunito']){
  const root='node_modules/@fontsource/'+font;
  fs.copyFileSync(root+'/files/'+font+'-latin-700-normal.woff2','dist/'+font+'.woff2');
  fs.copyFileSync(root+'/LICENSE','dist/'+font+'-LICENSE.txt');
}
const page = '<!doctype html>\n' + renderToStaticMarkup(createElement(LandingPage, { repo, ref }));
fs.writeFileSync('dist/index.html',page);
fs.writeFileSync('dist/.nojekyll','');
