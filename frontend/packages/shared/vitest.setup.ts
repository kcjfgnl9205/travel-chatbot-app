import { Window } from 'happy-dom'

// Node 26 ships an experimental built-in `localStorage` global. Without
// `--localstorage-file` it reads as `undefined`, and it shadows the Storage that
// happy-dom installs — so anything touching `localStorage` under test explodes
// with "Cannot read properties of undefined". Put a real happy-dom Storage back.
// Remove this once happy-dom/vitest handle the Node 26 global themselves.
const window = new Window()

for (const key of ['localStorage', 'sessionStorage'] as const) {
  Object.defineProperty(globalThis, key, {
    value: window[key],
    configurable: true,
    writable: true,
  })
}
