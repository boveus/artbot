// The 2018 build registered this exact URL. Keep serving it for returning visitors.
// No fetch handler or forced reload. An open performance can finish undisturbed.
self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

async function retire() {
  const oldCache = 'sw-precache-v3-sw-precache-webpack-plugin-' + self.registration.scope
  try {
    await caches.delete(oldCache)
  } catch (error) {
    console.warn('Artbot could not remove its old cache', error)
  }
  await self.registration.unregister()
}

self.addEventListener('activate', (event) => event.waitUntil(retire()))
