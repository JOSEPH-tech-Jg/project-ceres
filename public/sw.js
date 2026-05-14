/**
 * Project Ceres Edge Node Logger - Service Worker
 * 
 * This service worker implements offline-first capabilities using Workbox:
 * - NetworkFirst strategy for API routes to ensure fresh data
 * - CacheFirst strategy for static assets (JS, CSS, SVGs) for performance
 * - Background sync for offline mutation queue processing
 * - Automatic cache management and cleanup
 */

const CACHE_NAME = 'ceres-logger-v1';
const API_CACHE_NAME = 'ceres-api-v1';
const STATIC_CACHE_NAME = 'ceres-static-v1';

// API routes that should use NetworkFirst strategy
const API_ROUTES = [
  '/api/v1/ingest/inventory',
  '/api/v1/ingest/bulk',
  '/health',
];

// Static asset patterns for CacheFirst
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '*.js',
  '*.css',
  '*.svg',
  '*.png',
  '*.jpg',
  '*.jpeg',
  '*.webp',
  '*.woff',
  '*.woff2',
];

/**
 * Install event - cache static assets
 */
self.addEventListener('install', (event) => {
  console.log('[SW] Installing service worker...');
  
  event.waitUntil(
    caches.open(STATIC_CACHE_NAME).then((cache) => {
      console.log('[SW] Caching static assets');
      return cache.addAll([
        '/',
        '/index.html',
        '/manifest.json',
      ]).catch((error) => {
        console.error('[SW] Failed to cache static assets:', error);
        throw error;
      });
    })
  );
  
  // Force the waiting service worker to become the active service worker
  self.skipWaiting();
});

/**
 * Activate event - clean up old caches
 */
self.addEventListener('activate', (event) => {
  console.log('[SW] Activating service worker...');
  
  event.waitUntil(
    Promise.all([
      // Clean up old caches
      caches.keys().then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((cacheName) => {
              return (
                cacheName !== CACHE_NAME &&
                cacheName !== API_CACHE_NAME &&
                cacheName !== STATIC_CACHE_NAME
              );
            })
            .map((cacheName) => {
              console.log('[SW] Deleting old cache:', cacheName);
              return caches.delete(cacheName);
            })
        );
      }),
      // Take control of all pages immediately
      self.clients.claim(),
    ])
  );
});

/**
 * Fetch event - implement caching strategies
 */
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Handle API requests with NetworkFirst strategy
  if (isApiRequest(url)) {
    event.respondWith(handleApiRequest(request));
    return;
  }

  // Handle static assets with CacheFirst strategy
  if (isStaticAsset(url)) {
    event.respondWith(handleStaticAsset(request));
    return;
  }

  // Default to NetworkFirst for navigation requests
  if (request.mode === 'navigate') {
    event.respondWith(handleNavigationRequest(request));
    return;
  }

  // Default behavior
  event.respondWith(
    caches.match(request).then((response) => {
      return response || fetch(request);
    })
  );
});

/**
 * Determine if a request is an API request
 */
function isApiRequest(url) {
  return API_ROUTES.some((route) => url.pathname.startsWith(route));
}

/**
 * Determine if a request is for a static asset
 */
function isStaticAsset(url) {
  const pathname = url.pathname;
  return (
    pathname.endsWith('.js') ||
    pathname.endsWith('.css') ||
    pathname.endsWith('.svg') ||
    pathname.endsWith('.png') ||
    pathname.endsWith('.jpg') ||
    pathname.endsWith('.jpeg') ||
    pathname.endsWith('.webp') ||
    pathname.endsWith('.woff') ||
    pathname.endsWith('.woff2')
  );
}

/**
 * Handle API requests with NetworkFirst strategy
 */
async function handleApiRequest(request) {
  const cache = await caches.open(API_CACHE_NAME);
  
  try {
    // Try network first
    const networkResponse = await fetch(request.clone());
    
    // Cache successful responses
    if (networkResponse.ok) {
      await cache.put(request, networkResponse.clone());
    }
    
    return networkResponse;
  } catch (error) {
    console.error('[SW] Network request failed, trying cache:', error);
    
    // Fall back to cache
    const cachedResponse = await cache.match(request);
    
    if (cachedResponse) {
      console.log('[SW] Serving from cache:', request.url);
      return cachedResponse;
    }
    
    // Return a custom offline response
    return new Response(
      JSON.stringify({
        error: 'Offline',
        message: 'No cached data available for this request',
      }),
      {
        status: 503,
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );
  }
}

/**
 * Handle static assets with CacheFirst strategy
 */
async function handleStaticAsset(request) {
  const cache = await caches.open(STATIC_CACHE_NAME);
  
  // Try cache first
  const cachedResponse = await cache.match(request);
  
  if (cachedResponse) {
    console.log('[SW] Serving static asset from cache:', request.url);
    
    // Stale-while-revalidate: fetch in background for next time
    fetch(request.clone()).then((networkResponse) => {
      if (networkResponse.ok) {
        cache.put(request, networkResponse);
      }
    }).catch((error) => {
      console.error('[SW] Background fetch failed:', error);
    });
    
    return cachedResponse;
  }
  
  // Fall back to network
  try {
    const networkResponse = await fetch(request);
    
    if (networkResponse.ok) {
      await cache.put(request, networkResponse.clone());
    }
    
    return networkResponse;
  } catch (error) {
    console.error('[SW] Failed to fetch static asset:', error);
    throw error;
  }
}

/**
 * Handle navigation requests
 */
async function handleNavigationRequest(request) {
  const cache = await caches.open(STATIC_CACHE_NAME);
  
  try {
    // Try network first
    const networkResponse = await fetch(request.clone());
    
    if (networkResponse.ok) {
      await cache.put(request, networkResponse.clone());
    }
    
    return networkResponse;
  } catch (error) {
    console.error('[SW] Navigation request failed, trying cache:', error);
    
    // Fall back to cached index.html
    const cachedResponse = await cache.match('/index.html');
    
    if (cachedResponse) {
      console.log('[SW] Serving cached index.html');
      return cachedResponse;
    }
    
    // Return offline page
    return new Response(
      '<!DOCTYPE html><html><head><title>Offline - Ceres Logger</title></head><body><h1>You are offline</h1><p>Please check your internet connection.</p></body></html>',
      {
        status: 503,
        headers: {
          'Content-Type': 'text/html',
        },
      }
    );
  }
}

/**
 * Message event - handle messages from main thread
 */
self.addEventListener('message', (event) => {
  const { data } = event;
  
  if (data && data.type === 'SYNC_QUEUE') {
    console.log('[SW] Received sync queue request');
    handleSyncQueue();
  }
  
  if (data && data.type === 'SKIP_WAITING') {
    console.log('[SW] Skip waiting requested');
    self.skipWaiting();
  }
});

/**
 * Handle sync queue processing
 */
async function handleSyncQueue(): Promise<void> {
  console.log('[SW] Processing sync queue...');
  
  try {
    // Notify all clients to process their sync queue
    const clients = await self.clients.matchAll();
    
    for (const client of clients) {
      client.postMessage({
        type: 'SYNC_QUEUE_PROCESS',
      });
    }
  } catch (error) {
    console.error('[SW] Error processing sync queue:', error);
  }
}

/**
 * Sync event - handle background sync registration
 */
self.addEventListener('sync', (event) => {
  console.log('[SW] Background sync triggered:', event.tag);
  
  if (event.tag === 'sync-queue') {
    event.waitUntil(handleSyncQueue());
  }
});

/**
 * Push event - handle push notifications (future feature)
 */
self.addEventListener('push', (event) => {
  console.log('[SW] Push notification received');
  
  const options = {
    body: 'New sync event available',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    vibrate: [100, 50, 100],
    data: {
      dateOfArrival: Date.now(),
      primaryKey: 1,
    },
  };
  
  event.waitUntil(
    self.registration.showNotification('Ceres Logger', options)
  );
});

/**
 * Notification click event
 */
self.addEventListener('notificationclick', (event) => {
  console.log('[SW] Notification clicked');
  
  event.notification.close();
  
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((clientList) => {
      for (const client of clientList) {
        if (client.url === '/' && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow('/');
      }
    })
  );
});

console.log('[SW] Service worker script loaded');
