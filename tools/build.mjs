// Produce a single offline document using only Node standard library APIs.
import fs from 'node:fs'
import entry from './entry.mjs'
const html=fs.readFileSync('index.html','utf8')
 .replace('<link rel="stylesheet" href="src/style.css">',()=>'<style>'+fs.readFileSync('src/style.css','utf8')+'</style>')
 .replace('<script type="module" src="./src/app.js"></script>',()=>'<script>'+entry.combine(fs.readFileSync('src/app.js','utf8'))+'</script>')
 .replace('src="drift.mp3"',()=>'src="data:audio/mpeg;base64,'+fs.readFileSync('drift.mp3').toString('base64')+'"')
fs.writeFileSync('Musika.html',html)
