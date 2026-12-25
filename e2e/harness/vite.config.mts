import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const here = import.meta.dirname
const packageDir = resolve(here, '../../packages/prompt-area/dist')
const nodeModules = resolve(here, '../../node_modules')

/**
 * Builds the test page around `packages/prompt-area/dist`, the files that npm
 * serves. `--mode react-18` builds it with the oldest supported React.
 */
export default defineConfig(({ mode }) => {
  const suffix = mode === 'react-18' ? '-18' : ''
  const packageOf = (name: string) =>
    dirname(
      createRequire(import.meta.url).resolve(`${name}/package.json`, { paths: [nodeModules] }),
    )
  return {
    root: here,
    base: './',
    plugins: [react()],
    // The website's PostCSS setup is not for this page.
    css: { postcss: { plugins: [] } },
    resolve: {
      alias: [
        { find: /^prompt-area$/, replacement: resolve(packageDir, 'index.js') },
        { find: /^prompt-area\/core$/, replacement: resolve(packageDir, 'core/index.js') },
        { find: /^prompt-area\/styles\.css$/, replacement: resolve(packageDir, 'styles.css') },
        { find: /^react-dom(?=\/|$)/, replacement: packageOf(`react-dom${suffix}`) },
        { find: /^react(?=\/|$)/, replacement: packageOf(`react${suffix}`) },
      ],
    },
    // React's development build reports mistakes that production stays silent about.
    define: { 'process.env.NODE_ENV': '"development"' },
    build: { outDir: resolve(here, 'dist', mode), emptyOutDir: true, minify: false },
  }
})
