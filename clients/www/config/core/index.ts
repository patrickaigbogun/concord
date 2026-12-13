import { cp } from 'node:fs/promises'
import path from 'node:path'
import type { DexPlugin } from '@dex/core'
import router from './router'
import server from './server'
import api from './api'
import build from './build'

const copyPublicAssetsPlugin: DexPlugin = {
  name: 'copy-public-assets',
  async onAfterBuild({ rootDir, buildDir }) {
    const publicDir = path.join(rootDir, 'web/public')
    await cp(publicDir, buildDir, {
      recursive: true,
      force: true,
      filter: (src) => {
        const rel = path.relative(publicDir, src)
        if (!rel) return true
        return (
          rel !== 'index.html' &&
          rel !== path.join('assets', 'client.js') &&
          rel !== path.join('assets', 'styles.css')
        )
      },
    })
  },
}

export default {
  ...build,
  ...server,
  ...router,
  ...api,
  router,
  server,
  api,
  build,
  plugins: [copyPublicAssetsPlugin],
}
