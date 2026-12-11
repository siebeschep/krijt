import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Connect, type Plugin } from 'vite'
import { resolve } from 'node:path'

// VITE_BASE: submap waar de site staat (bv. /krijt/ op GitHub Pages). Standaard de root.
const base = process.env.VITE_BASE || '/'

/** Drie apps in één site: Krijt (/), Krijt Beheer (/beheer/) en het platform (/platform/).
 *  Lokaal moet elke diepe link (bv. /beheer/rooster) de juiste app laden. */
function apps(): Plugin {
  const herschrijf: Connect.NextHandleFunction = (req, _res, next) => {
    const url = req.url ?? ''
    const m = url.slice(base.length - 1).match(/^\/(beheer|platform)(\/[^.?]*)?(\?.*)?$/)
    if (url.startsWith(base) && m) req.url = `${base}${m[1]}/index.html${m[3] ?? ''}`
    next()
  }
  return {
    name: 'krijt-apps',
    configureServer: (s) => { s.middlewares.use(herschrijf) },
    configurePreviewServer: (s) => { s.middlewares.use(herschrijf) },
  }
}

export default defineConfig({
  base,
  plugins: [apps(), react(), tailwindcss()],
  build: {
    rollupOptions: {
      input: {
        krijt: resolve(__dirname, 'index.html'),
        beheer: resolve(__dirname, 'beheer/index.html'),
        platform: resolve(__dirname, 'platform/index.html'),
      },
    },
  },
})
