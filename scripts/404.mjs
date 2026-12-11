// GitHub Pages toont 404.html voor elk onbekend pad. Dat is Krijt zelf, behalve voor diepe links naar
// Krijt Beheer of het platform (bv. /krijt/beheer/rooster): die sturen we door naar de juiste app.
import { readFileSync, writeFileSync } from 'node:fs'

const base = process.env.VITE_BASE || '/'
const html = readFileSync('dist/index.html', 'utf8')
const script = `<script>(function(){try{var b=${JSON.stringify(base)},p=location.pathname;if(p.indexOf(b)!==0)return;` +
  `var m=p.slice(b.length).match(/^(beheer|platform)(\\/.*)$/);if(m&&m[2]!=='/'){` +
  `sessionStorage.setItem('krijt-pad-'+m[1],m[2]+location.search+location.hash);location.replace(b+m[1]+'/')}}catch(e){}})()</script>`
if (!html.includes('<head>')) throw new Error('Geen <head> in dist/index.html')
writeFileSync('dist/404.html', html.replace('<head>', '<head>\n    ' + script))
console.log('404.html gemaakt')
