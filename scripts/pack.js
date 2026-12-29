const fs = require('node:fs');
const path = require('node:path');
const postcss = require('postcss');
const tailwind = require('tailwindcss');
process.chdir(path.join(__dirname, '..'));

async function pack() {
  const source = fs.readFileSync('src/skyhaven_source.html', 'utf8');
  const { css } = await postcss([tailwind({content: [{raw: source, extension: 'html'}]})])
    .process('@tailwind base; @tailwind components; @tailwind utilities;', {from: undefined});
  fs.writeFileSync('src/utilities.css', css);
  const html = source
    .replace(/<link rel="stylesheet" href="(haven|market|cooperative)\.css">/g, (_,file) => '<style>'+fs.readFileSync('src/'+file+'.css','utf8')+'</style>')
    .replace(/<script src="([a-z]+\.js)"><\/script>/g, (_, file) => '<script>'+fs.readFileSync('src/'+file,'utf8')+'\n</script>')
    .replace('<link rel="stylesheet" href="utilities.css">', () => '<style>'+css+'</style>')
    .replace(/<script src="\.\.\/node_modules\/([^"]+)"><\/script>/g, (_, file) => {
      const js = fs.readFileSync('node_modules/'+file, 'utf8')
        .replace(/^( \* @author: [^,\r\n]+), [^\s@]+@[^\s]+$/gm, '$1')
        .replace(/^ \* +$/gm, ' *')
        .replace(/^\/\/# sourceMappingURL=.*/gm,'');
      return '<script>'+js.replace(/<\/script/gi, '<\\/script')+'\n</script>';
    })
    .replace(/\.\.\/assets\/sprites\/([\w-]+\.(png|jpg))/g, (_, file, ext) =>
      'data:image/'+(ext === 'jpg' ? 'jpeg' : ext)+';base64,'+fs.readFileSync('assets/sprites/'+file,'base64'));
  const notices=['three/LICENSE','tailwindcss/LICENSE'].map(file=>file+'\n'+fs.readFileSync('node_modules/'+file,'utf8')).join('\n');
  fs.writeFileSync('public/index.html',html+'\n<!--\n'+notices+'\n-->\n');
}
pack().catch(err=>{ console.error(err); process.exitCode=1; });
