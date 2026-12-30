// Nitsuh Cafe Operations PWA Service Worker
const CACHE_NAME = 'nitsuh-pwa-v2';
const LANGUAGE_CACHE = 'nitsuh-language'; // written by savePushLanguage() in lib/tr.ts
const OFFLINE_URL = '/offline.html';

const PRECACHE_ASSETS = [
  OFFLINE_URL,
  '/manifest.json',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
  '/icons/apple-touch-icon.png',
  '/nitsuh-logo.png',
  '/nitsuh-logo-circular.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME && key !== LANGUAGE_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache API calls, health checks, or Socket.IO transport
  if (
    url.pathname.startsWith('/api') ||
    url.pathname.startsWith('/socket.io')
  ) {
    return;
  }

  // Navigation requests: network-first with branded offline fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        const offline = await cache.match(OFFLINE_URL);
        return offline || Response.error();
      })
    );
    return;
  }

  // Static assets & images: stale-while-revalidate for smooth UI performance
  const isStaticAsset =
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/menu-images/') ||
    url.pathname === '/manifest.json' ||
    url.pathname.startsWith('/nitsuh-logo');

  if (isStaticAsset) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.status === 200) {
              cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => undefined);

        return cached || (await networkPromise) || Response.error();
      })
    );
  }
});

// Amharic for notification text (same matching as lib/tr.ts); returns the text unchanged in English mode
async function getTranslator() {
  let dictionary = {};
  try {
    const saved = await (await caches.open(LANGUAGE_CACHE)).match('/push-dictionary');
    if (saved) dictionary = await saved.json();
  } catch (e) {}
  const literal = (key) => key.replace(/\{\d+\}/g, '');
  const templates = Object.keys(dictionary)
    .filter((key) => /\{\d+\}/.test(key) && (literal(key).match(/[A-Za-z]/g) || []).length >= 3)
    .sort((a, b) => literal(b).length - literal(a).length);

  const translate = (text) => {
    if (!text || Object.prototype.hasOwnProperty.call(dictionary, text)) return text ? dictionary[text] : text;
    for (const key of templates) {
      const slots = [];
      const source = key
        .split(/(\{\d+\})/)
        .map((part) => {
          const slot = part.match(/^\{(\d+)\}$/);
          if (!slot) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          slots.push(Number(slot[1]));
          return '([\\s\\S]*?)';
        })
        .join('');
      const match = text.match(new RegExp(`^${source}$`));
      if (!match) continue;
      const values = {};
      slots.forEach((slot, i) => (values[slot] = translate(match[i + 1])));
      return dictionary[key].replace(/\{(\d+)\}/g, (_, i) => values[i] || '');
    }
    return text;
  };
  return translate;
}

// Handle incoming Web Push Notifications
self.addEventListener('push', (event) => {
  let data = { title: 'Nitsuh Order Alert', body: 'New restaurant activity update', url: '/' };
  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data.body = event.data.text();
    }
  }

  // A new kitchen order shakes the phone longer and stays on the screen until someone touches it
  const isKitchenOrder = data.type === 'ORDER_CREATED' && data.url === '/kds';

  const buildOptions = (tr) => ({
    body: tr(data.body),
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-192x192.png',
    vibrate: isKitchenOrder ? [600, 200, 600, 200, 600, 200, 600] : [150, 80, 150],
    requireInteraction: isKitchenOrder,
    tag: data.tag || 'nitsuh-alert',
    renotify: true, // ring again when an alert replaces an older one
    silent: false,
    data: {
      url: data.url || '/',
      dateOfArrival: Date.now(),
    },
    actions: [
      { action: 'open', title: tr('Open View') },
      { action: 'close', title: tr('Dismiss') },
    ],
  });

  event.waitUntil(
    getTranslator()
      .catch(() => (text) => text)
      .then((tr) => self.registration.showNotification(tr(data.title) || 'Nitsuh Foods', buildOptions(tr)))
  );
});

// Handle Notification Clicks
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'close') return;

  const targetUrl = event.notification.data?.url || '/';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
