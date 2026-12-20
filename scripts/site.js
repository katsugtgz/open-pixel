const fs = require('node:fs');
const path = require('node:path');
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
const page = fs.readFileSync('public/site/index.html','utf8')
  .replaceAll('REPO_URL/blob/SOURCE_REF',repo+'/blob/'+ref)
  .replaceAll('REPO_URL',repo+'/tree/'+ref);
fs.writeFileSync('dist/index.html',page);
fs.writeFileSync('dist/.nojekyll','');
