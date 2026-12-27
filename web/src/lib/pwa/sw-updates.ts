export interface SwUpdateHandle {
  applyUpdate: () => void;
}

export interface MinimalServiceWorkerLike {
  state: string;
  postMessage: (message: unknown) => void;
  addEventListener?: (type: string, listener: () => void) => void;
}

export interface MinimalRegistrationLike {
  waiting: MinimalServiceWorkerLike | null;
  installing: MinimalServiceWorkerLike | null;
  addEventListener: (type: string, listener: () => void) => void;
}

/**
 * Pure helper used by both runtime SW registration and offline unit tests:
 * returns true when a new waiting worker is ready to replace an existing active controller.
 */
export function hasPendingServiceWorkerUpdate(
  registration: Pick<MinimalRegistrationLike, "waiting">,
  hasExistingController: boolean,
): boolean {
  return Boolean(registration.waiting && hasExistingController);
}

/**
 * Prevents an unsolicited reload on first visit when `clients.claim()` attaches
 * the initial controller for the very first time.
 */
export function shouldReloadOnControllerChange(
  hadControllerBeforeRegistration: boolean,
  alreadyReloading: boolean,
): boolean {
  return hadControllerBeforeRegistration && !alreadyReloading;
}

/**
 * Subscribes to Biruni's Service Worker lifecycle and invokes `onUpdateReady`
 * whenever a newly installed snapshot/app bundle is waiting to activate.
 */
export function registerBiruniServiceWorker(
  baseUrl: string,
  onUpdateReady: (handle: SwUpdateHandle) => void,
): () => void {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return () => {};
  }

  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  let notified = false;
  let activeWaiting: ServiceWorker | null = null;

  const notifyOnce = (worker: ServiceWorker) => {
    activeWaiting = worker;
    if (notified) return;
    notified = true;
    onUpdateReady({
      applyUpdate: () => {
        activeWaiting?.postMessage({ type: "SKIP_WAITING" });
      },
    });
  };

  const onControllerChange = () => {
    if (!shouldReloadOnControllerChange(hadController, reloading)) return;
    reloading = true;
    window.location.reload();
  };

  navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  let cancelled = false;

  const start = () => {
    navigator.serviceWorker
      .register(`${normalizedBase}sw.js`, { scope: normalizedBase })
      .then((reg) => {
        if (cancelled) return;
        if (hasPendingServiceWorkerUpdate(reg, Boolean(navigator.serviceWorker.controller)) && reg.waiting) {
          notifyOnce(reg.waiting);
        }

        reg.addEventListener("updatefound", () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (
              installing.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              notifyOnce(installing);
            }
          });
        });
      })
      .catch(() => {
        // Non-fatal: app stays fully usable even if SW registration fails
      });
  };

  if (document.readyState === "complete") {
    start();
  } else {
    window.addEventListener("load", start, { once: true });
  }

  return () => {
    cancelled = true;
    window.removeEventListener("load", start);
    navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
  };
}
