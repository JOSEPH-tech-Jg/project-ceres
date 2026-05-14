/**
 * Project Ceres Edge Node Logger - Service Worker Registration
 * 
 * This module handles service worker registration and lifecycle management.
 * It provides a clean interface for the application to interact with the service worker.
 */

import { Workbox } from 'workbox-window';

let wb: Workbox | null = null;

/**
 * Register the service worker
 * 
 * @returns Promise that resolves when registration is complete
 */
export async function registerServiceWorker(): Promise<void> {
  if (!('serviceWorker' in navigator)) {
    console.warn('[SW] Service workers are not supported in this browser');
    return;
  }

  if (process.env.NODE_ENV === 'development') {
    console.log('[SW] Service worker registration skipped in development');
    return;
  }

  try {
    // Register the service worker using workbox-window
    wb = new Workbox('/sw.js', {
      scope: '/',
    });

    // Handle service worker updates
    wb.addEventListener('waiting', (event) => {
      console.log('[SW] New service worker waiting:', event);
      
      // Notify the user about the update
      if (confirm('A new version is available. Would you like to update?')) {
        wb?.messageSkipWaiting();
      }
    });

    wb.addEventListener('controlling', (event) => {
      console.log('[SW] Service worker is now controlling the page:', event);
      // Reload the page to activate the new service worker
      window.location.reload();
    });

    wb.addEventListener('activated', (event) => {
      console.log('[SW] Service worker activated:', event);
    });

    wb.addEventListener('installed', (event) => {
      console.log('[SW] Service worker installed:', event);
    });

    // Register the service worker
    await wb.register();
    
    console.log('[SW] Service worker registered successfully');
  } catch (error) {
    console.error('[SW] Failed to register service worker:', error);
    throw error;
  }
}

/**
 * Unregister the service worker
 * 
 * @returns Promise that resolves when unregistration is complete
 */
export async function unregisterServiceWorker(): Promise<void> {
  if (!('serviceWorker' in navigator)) {
    return;
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration();
    
    if (registration) {
      await registration.unregister();
      console.log('[SW] Service worker unregistered successfully');
    }
  } catch (error) {
    console.error('[SW] Failed to unregister service worker:', error);
    throw error;
  }
}

/**
 * Get the current service worker registration
 * 
 * @returns Promise that resolves to the service worker registration or null
 */
export async function getServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) {
    return null;
  }

  try {
    return await navigator.serviceWorker.getRegistration();
  } catch (error) {
    console.error('[SW] Failed to get service worker registration:', error);
    return null;
  }
}

/**
 * Check if a service worker is controlling the page
 * 
 * @returns Boolean indicating if a service worker is controlling the page
 */
export function isServiceWorkerControlling(): boolean {
  return navigator.serviceWorker.controller !== null;
}

/**
 * Send a message to the service worker
 * 
 * @param message - The message to send
 * @returns Promise that resolves when the message is sent
 */
export async function sendMessageToServiceWorker(message: unknown): Promise<void> {
  if (!('serviceWorker' in navigator)) {
    throw new Error('Service workers are not supported');
  }

  const registration = await getServiceWorkerRegistration();
  
  if (!registration || !registration.active) {
    throw new Error('No active service worker found');
  }

  return new Promise((resolve, reject) => {
    const messageChannel = new MessageChannel();
    
    messageChannel.port1.onmessage = (event) => {
      if (event.data.error) {
        reject(new Error(event.data.error));
      } else {
        resolve();
      }
    };

    registration.active.postMessage(message, [messageChannel.port2]);
  });
}

/**
 * Trigger sync queue processing in the service worker
 * 
 * @returns Promise that resolves when sync is triggered
 */
export async function triggerSyncQueue(): Promise<void> {
  return sendMessageToServiceWorker({ type: 'SYNC_QUEUE' });
}

/**
 * Request service worker to skip waiting and activate immediately
 * 
 * @returns Promise that resolves when skip waiting is requested
 */
export async function requestSkipWaiting(): Promise<void> {
  return sendMessageToServiceWorker({ type: 'SKIP_WAITING' });
}

/**
 * Listen for messages from the service worker
 * 
 * @param callback - Callback function to handle messages
 * @returns Cleanup function to remove the listener
 */
export function listenToServiceWorkerMessages(
  callback: (event: MessageEvent) => void
): () => void {
  if (!('serviceWorker' in navigator)) {
    return () => {};
  }

  const handler = (event: MessageEvent) => {
    callback(event);
  };

  navigator.serviceWorker.addEventListener('message', handler);
  
  return () => {
    navigator.serviceWorker.removeEventListener('message', handler);
  };
}

export default {
  registerServiceWorker,
  unregisterServiceWorker,
  getServiceWorkerRegistration,
  isServiceWorkerControlling,
  sendMessageToServiceWorker,
  triggerSyncQueue,
  requestSkipWaiting,
  listenToServiceWorkerMessages,
};
