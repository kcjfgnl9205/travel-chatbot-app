// App-local barrel for shared lib utilities — re-exports the package's `lib`
// subpath so consuming code imports from `@/shared/lib` (mirrors `@/shared/ui`).
export * from '@travel-chatbot-admin/shared/lib'
export { IMAGE_ACCEPT, MAX_IMAGE_BYTES, validateImageFile } from './imageFile'
