import {readFileSync} from 'node:fs'
import {defineConfig} from 'vite'
import {fileURLToPath} from 'node:url'
import entry from './tools/entry.mjs'

const main = fileURLToPath(new URL('./src/app.js', import.meta.url)).replaceAll('\\', '/')
export default defineConfig({
  base: '/musika/',
  publicDir: false,
  plugins: [{
    name: 'musika-entry',
    enforce: 'pre',
    generateBundle() {
      for (const fileName of ['LICENSE', 'THIRD-PARTY-NOTICES.txt']) {
        const source = readFileSync(new URL(fileName, import.meta.url))
        this.emitFile({type: 'asset', fileName, source})
      }
    },
    transform(code, id) {
      if (id.split('?')[0] !== main) return
      for (const file of entry.files) this.addWatchFile(file)
      return {code: entry.combine(code), map: null}
    }
  }]
})
