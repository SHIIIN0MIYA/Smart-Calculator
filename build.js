const fs = require('fs');
const path = require('path');

const APP_VERSION = '1.3.0';
const ROOT = __dirname;
const template = fs.readFileSync(path.join(ROOT, 'src/index.template.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'src/ui/styles.css'), 'utf8');

const jsFiles = [
  'src/math/bigdec.js',
  'src/math/rational.js',
  'src/math/cas.js',
  'src/math/calculus_ext.js',
  'src/math/editor.js',
  'src/modules/registry.js',
  'src/ui/fx.js',
  'src/ui/app.js'
];

const jsBundle = jsFiles
  .map(f => `// === ${f} ===\n` + fs.readFileSync(path.join(ROOT, f), 'utf8'))
  .join('\n\n');

const output = template
  .replace('/* INLINE_CSS */', () => css)
  .replace('/* INLINE_JS */', () => jsBundle);

const outPath = path.join(ROOT, '高级计算器.html');
fs.writeFileSync(outPath, output, 'utf8');

const kb = (Buffer.byteLength(output, 'utf8') / 1024).toFixed(1);
console.log(`Built standalone app v${APP_VERSION}: ${outPath} (${kb} KB)`);
