// Keep the licenses of the exact installed runtimes and typefaces with the static build.
import { readFile, writeFile } from 'node:fs/promises'

const files = [
  'react/LICENSE',
  'react-dom/LICENSE',
  'scheduler/LICENSE',
  '@fontsource-variable/dm-sans/LICENSE',
  '@fontsource/instrument-serif/LICENSE',
  '@fontsource/ibm-plex-mono/LICENSE',
  'cactus-needle/NOTICE',
  'cactus-needle/LICENSE',
  'cactus-needle/vendor/LICENSE',
]
const notices = await Promise.all(
  files.map(async (path) => path + '\n\n' + (await readFile('node_modules/' + path, 'utf8'))),
)
await writeFile('dist/third-party-notices.txt', notices.join('\n\n' + '-'.repeat(80) + '\n\n'))
