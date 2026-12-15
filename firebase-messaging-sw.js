const SW_VERSION = "v6.26-renovado-primeiro-dia-producao-20261214";
const CACHE_PREFIX = 'lumix-cobrador-';
const SHELL_CACHE = `${CACHE_PREFIX}shell-${SW_VERSION}`;
const RUNTIME_CACHE = `${CACHE_PREFIX}runtime-${SW_VERSION}`;
const APP_SHELL = [
  './',
  './index.html',
  './profile-photo.mjs?v=20261211-fotos-1',
  './loan-renewal.mjs?v=20261214-renovado-primeiro-dia-2',
  './daily-listings.mjs?v=20261210-listagem-completa',
  './manifest.json',
  './MotoIcono.png',
  './loan-calculations.js?v=20261124-parcelas-atrasadas',
  './payment-timing.mjs?v=20261103-1600'
];
const OPTIONAL_STATIC_ASSETS = [
  'https://unpkg.com/lucide@latest',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.5.12/cropper.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.5.12/cropper.min.js',
  'https://www.gstatic.com/firebasejs/9.15.0/firebase-app.js',
  'https://www.gstatic.com/firebasejs/9.15.0/firebase-auth.js',
  'https://www.gstatic.com/firebasejs/9.15.0/firebase-firestore.js',
  'https://www.gstatic.com/firebasejs/9.15.0/firebase-messaging.js',
  'https://www.gstatic.com/firebasejs/9.15.0/firebase-storage.js',
  'https://www.gstatic.com/firebasejs/9.15.0/firebase-functions.js'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL_CACHE);
    await shell.addAll(APP_SHELL);
    const runtime = await caches.open(RUNTIME_CACHE);
    await runtime.put('./profile-photo.mjs?v=20261211-fotos-1', await shell.match('./profile-photo.mjs?v=20261211-fotos-1'));
    await runtime.put('./loan-renewal.mjs?v=20261214-renovado-primeiro-dia-2', await shell.match('./loan-renewal.mjs?v=20261214-renovado-primeiro-dia-2'));
    await runtime.put('./daily-listings.mjs?v=20261210-listagem-completa', await shell.match('./daily-listings.mjs?v=20261210-listagem-completa'));
    await Promise.allSettled(OPTIONAL_STATIC_ASSETS.map(url => runtime.add(url)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter(name => name.startsWith(CACHE_PREFIX) && ![SHELL_CACHE, RUNTIME_CACHE].includes(name))
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

function isCacheableStaticRequest(requestUrl) {
  const allowedHosts = new Set([
    'unpkg.com',
    'cdnjs.cloudflare.com',
    'fonts.googleapis.com',
    'fonts.gstatic.com',
    'www.gstatic.com',
    'firebasestorage.googleapis.com',
    'placehold.co',
    'raw.githubusercontent.com'
  ]);
  return allowedHosts.has(requestUrl.hostname);
}

async function networkFirst(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    return (await cache.match(request))
      || (await cache.match('./index.html'))
      || Response.error();
  }
}

async function cacheFirstWithRefresh(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);
  const refresh = fetch(request).then(response => {
    if (response && (response.ok || response.type === 'opaque')) {
      cache.put(request, response.clone());
    }
    return response;
  }).catch(() => null);
  return cached || (await refresh) || Response.error();
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }
  if (url.origin === self.location.origin) {
    event.respondWith(cacheFirstWithRefresh(request));
    return;
  }
  if (isCacheableStaticRequest(url)) {
    event.respondWith(cacheFirstWithRefresh(request));
  }
});

// Importa los scripts de Firebase. Esto debe hacerse primero.
importScripts("https://www.gstatic.com/firebasejs/9.15.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/9.15.0/firebase-messaging-compat.js");

// Configuración de Firebase.
const firebaseConfig = {
    apiKey: "AIzaSyBRxJjpH6PBi-GRxOXS8klv-8v91sO4X-Y",
    authDomain: "lumix-financas-app.firebaseapp.com",
    projectId: "lumix-financas-app",
    storageBucket: "lumix-financas-app.firebasestorage.app",
    messagingSenderId: "463777495321",
    // [CORRECCIÓN CRÍTICA] Se ha corregido el appId. Ahora es idéntico al de la aplicación principal.
    appId: "1:463777495321:web:106118f53f56abd206ed88"
};

// Inicializa Firebase.
firebase.initializeApp(firebaseConfig);

// Obtén la instancia de Messaging DESPUÉS de inicializar Firebase.
const messaging = firebase.messaging();

console.log(`[SW-COBRADOR] Service Worker ${SW_VERSION} cargado y listo.`);

/**
 * [LÓGICA CLAVE PARA MOSTRAR NOTIFICACIONES]
 * Esto se ejecuta cuando llega un mensaje y la app está cerrada o en segundo plano.
 */
messaging.onBackgroundMessage((payload) => {
  const LOG_PREFIX = `[SW-COBRADOR-DIAGNOSTICO ${SW_VERSION}]`;
  console.log(`${LOG_PREFIX} >>> ¡MENSAJE EN SEGUNDO PLANO RECIBIDO! <<<`, payload);

  try {
    if (!payload.data) {
      console.error(`${LOG_PREFIX} ERROR FATAL: El payload no contiene la sección 'data'. No se puede mostrar la notificación.`);
      return;
    }
    console.log(`${LOG_PREFIX} Payload 'data' validado.`, payload.data);

    const notificationTitle = payload.data.title;
    const notificationOptions = {
      body: payload.data.body,
      icon: payload.data.icon,
      tag: 'lumix-cobrador-notification', 
      data: {
        url: payload.data.url 
      }
    };
    console.log(`${LOG_PREFIX} Opciones de notificación preparadas:`, notificationOptions);

    console.log(`${LOG_PREFIX} Intentando mostrar la notificación AHORA...`);
    // self.registration.showNotification devuelve una "Promise", la retornamos para que el SW sepa que debe esperar.
    return self.registration.showNotification(notificationTitle, notificationOptions)
      .then(() => {
        console.log(`${LOG_PREFIX} ¡ÉXITO! showNotification() se completó.`);
      })
      .catch(err => {
        console.error(`${LOG_PREFIX} ERROR DENTRO de showNotification():`, err);
      });

  } catch (error) {
    console.error(`${LOG_PREFIX} ERROR CATASTRÓFICO DENTRO DE onBackgroundMessage:`, error);
  }
});

// [CORRECCIÓN DEL BUCLE INFINITO]
// Se han eliminado los listeners 'install' y 'activate' que contenían self.skipWaiting() y self.clients.claim().
// Esto puede causar un bucle de recarga si la página principal tiene un script que fuerza la recarga cuando se activa un nuevo SW.
// Al eliminarlos, el SW se actualizará de forma segura en segundo plano, y se activará cuando el usuario cierre todas las pestañas de la app.
// Este es el comportamiento estándar y más seguro.


/**
 * [LÓGICA PARA EL CLIC]
 * Esto se ejecuta cuando el usuario toca la notificación.
 */

// [MODIFICACIÓN] Se reemplaza la lógica simple por la versión robusta del SW Cliente
// para manejar mejor el enfoque/apertura de ventanas.
self.addEventListener('notificationclick', (event) => {
    const LOG_PREFIX = `[SW-COBRADOR ${SW_VERSION}]`; // Prefijo actualizado para cobrador
    console.log(`${LOG_PREFIX} El usuario hizo clic en la notificación.`);
    const targetUrl = event.notification.data.url || self.location.origin;
    event.notification.close();

    // Lógica robusta copiada del SW Cliente
    const promiseChain = clients.matchAll({
        type: "window",
        includeUncontrolled: true
    }).then((windowClients) => {
        // Busca si ya hay una ventana abierta con la misma URL.
        const existingClient = windowClients.find(client => client.url === targetUrl && 'focus' in client);

        if (existingClient) {
            console.log(`${LOG_PREFIX} Ventana existente encontrada. Enfocando...`);
            return existingClient.focus();
        }

        // Si no hay una ventana con la URL exacta, pero hay alguna ventana de la app abierta...
        if (windowClients.length > 0) {
            console.log(`${LOG_PREFIX} Otra ventana de la app está abierta. Navegando y enfocando...`);
            // La navega a la URL correcta y luego la enfoca.
            // [CORRECCIÓN PEQUEÑA]: Usar windowClients[0] directamente
            const clientToNavigate = windowClients[0];
            return clientToNavigate.navigate(targetUrl).then(client => client ? client.focus() : null); // Añadido check por si navigate no devuelve cliente
        }

        // Si no hay ninguna ventana abierta, abre una nueva.
        console.log(`${LOG_PREFIX} Ninguna ventana abierta. Abriendo una nueva.`);
        return clients.openWindow(targetUrl);
    })
    .catch(err => { // Añadido catch para depuración
        console.error(`${LOG_PREFIX} Error en la lógica de notificationclick:`, err);
    });

    event.waitUntil(promiseChain);
});



