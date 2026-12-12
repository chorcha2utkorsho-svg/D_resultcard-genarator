import { useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __dlikonDeferredPrompt?: BeforeInstallPromptEvent | null;
    __dlikonPwaInstalled?: boolean;
  }
}

let sharedDeferredPrompt: BeforeInstallPromptEvent | null =
  typeof window !== 'undefined' ? window.__dlikonDeferredPrompt || null : null;
let sharedIsInstalled =
  typeof window !== 'undefined'
    ? Boolean(
        window.__dlikonPwaInstalled ||
          window.matchMedia('(display-mode: standalone)').matches ||
          (window.navigator as unknown as { standalone?: boolean }).standalone === true
      )
    : false;

const subscribers = new Set<() => void>();
let listenersAttached = false;

function notifySubscribers() {
  subscribers.forEach((cb) => cb());
}

function ensureGlobalListeners() {
  if (typeof window === 'undefined' || listenersAttached) return;
  listenersAttached = true;

  if (window.__dlikonDeferredPrompt && !sharedDeferredPrompt) {
    sharedDeferredPrompt = window.__dlikonDeferredPrompt;
  }

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    window.__dlikonDeferredPrompt = sharedDeferredPrompt;
    notifySubscribers();
  });

  window.addEventListener('dlikon-pwa-prompt-ready', () => {
    if (window.__dlikonDeferredPrompt) {
      sharedDeferredPrompt = window.__dlikonDeferredPrompt;
      notifySubscribers();
    }
  });

  window.addEventListener('appinstalled', () => {
    sharedIsInstalled = true;
    sharedDeferredPrompt = null;
    window.__dlikonDeferredPrompt = null;
    window.__dlikonPwaInstalled = true;
    notifySubscribers();
  });

  window.addEventListener('dlikon-pwa-installed', () => {
    sharedIsInstalled = true;
    sharedDeferredPrompt = null;
    notifySubscribers();
  });
}

ensureGlobalListeners();

function detectMobileCapabilities() {
  if (typeof window === 'undefined') {
    return {
      isIOS: false,
      isAndroid: false,
      isInAppBrowser: false,
      chromeIntentUrl: '',
    };
  }
  const ua = (window.navigator.userAgent || '').toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isAndroid = /android/.test(ua);
  const isInAppBrowser =
    isAndroid &&
    (/fban|fbav|fb_iab|instagram|whatsapp|messenger|micromessenger|line\/|; wv\)/i.test(ua) ||
      (/wv/.test(ua) && /version\/\d+/i.test(ua)));

  const scheme = window.location.protocol === 'http:' ? 'http' : 'https';
  const chromeIntentUrl = isAndroid
    ? `intent://${window.location.host}${window.location.pathname}${window.location.search}#Intent;scheme=${scheme};package=com.android.chrome;end`
    : '';

  return {
    isIOS,
    isAndroid,
    isInAppBrowser,
    chromeIntentUrl,
  };
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() => {
    ensureGlobalListeners();
    return (
      sharedDeferredPrompt ||
      (typeof window !== 'undefined' ? window.__dlikonDeferredPrompt || null : null)
    );
  });
  const [isInstalled, setIsInstalled] = useState<boolean>(() => sharedIsInstalled);
  const [caps, setCaps] = useState(() => detectMobileCapabilities());

  useEffect(() => {
    ensureGlobalListeners();
    setCaps(detectMobileCapabilities());

    const syncState = () => {
      const standalone =
        sharedIsInstalled ||
        Boolean(window.__dlikonPwaInstalled) ||
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      setIsInstalled(standalone);
      setDeferredPrompt(sharedDeferredPrompt || window.__dlikonDeferredPrompt || null);
    };

    syncState();
    subscribers.add(syncState);

    return () => {
      subscribers.delete(syncState);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    const promptEvent =
      deferredPrompt ||
      sharedDeferredPrompt ||
      (typeof window !== 'undefined' ? window.__dlikonDeferredPrompt || null : null);

    if (!promptEvent) return false;

    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      sharedDeferredPrompt = null;
      if (typeof window !== 'undefined') {
        window.__dlikonDeferredPrompt = null;
      }
      if (outcome === 'accepted') {
        sharedIsInstalled = true;
        if (typeof window !== 'undefined') {
          window.__dlikonPwaInstalled = true;
        }
        notifySubscribers();
        return true;
      }
      notifySubscribers();
      return false;
    } catch {
      return false;
    }
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS: caps.isIOS,
    isAndroid: caps.isAndroid,
    isInAppBrowser: caps.isInAppBrowser,
    chromeIntentUrl: caps.chromeIntentUrl,
    install,
  };
}
