const include = [
  'vue',
  'axios',
  'vue-router',
  'lodash-es'
]

// Loads its .wasm through import.meta.url, which pre-bundling would break
const exclude = ['@jsquash/webp']

export { include, exclude }
