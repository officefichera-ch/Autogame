import { readFile, writeFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const dataURL = text => 'data:text/javascript;base64,' + Buffer.from(text).toString('base64');
const core = await read('./vendor/three.core.min.js');
const three = (await read('./vendor/three.module.min.js')).replaceAll('./three.core.min.js', 'three-core');
const map = { imports: { 'three': dataURL(three), 'three-core': dataURL(core) } };
const page = (await read('./src/page.html'))
  .replace('<!-- IMPORT_MAP -->', '<script type="importmap">' + JSON.stringify(map) + '</script>')
  .replace('<!-- GAME -->', '<script type="module">\n' + (await read('./src/game.js')).replaceAll('</script', '<\\/script') + '\n</script>');
await writeFile(new URL('./index.html', import.meta.url), page);
console.log('index.html erstellt');
