// Re-export everything the shared design-system package exposes (components,
// composables, utils). `export *` means adding to @travel-chatbot-admin/shared needs NO change
// here — consuming code keeps importing from `@/shared/ui`. Add app-only shared UI
// (not in the package) with extra `export { X } from './X'` lines below if needed.
export * from '@travel-chatbot-admin/shared'
