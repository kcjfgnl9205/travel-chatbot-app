/**
 * Route paths and names as typed enums. Lives in `shared` (not `app`) so **page
 * slices can import it** for their colocated route definitions without breaking
 * FSD layering.
 *
 * - `AppRoute` — paths. Use in `<RouterLink :to>`, `router.push(path)` and guards.
 * - `AppRouteName` — route names. Use in `router.push({ name })` and `to.name` checks.
 *
 * No route string is written inline anywhere else: a path change happens here only,
 * and typos fail at compile time instead of at runtime.
 */

export enum AppRoute {
  Home = '/',
  About = '/about',
}

export enum AppRouteName {
  Home = 'home',
  About = 'about',
}
