// Subpath-safe PWA install & offline-update controller for Puzzle Village.
// Follows the isolated base-scoped pattern verified on seajhawk.github.io so sibling apps never collide.
const BASE_URL = (import.meta.env?.BASE_URL ?? '/').replace(/\/?$/, '/');
export const SW_URL = `${BASE_URL}pv-sw.js`;
export const SW_SCOPE = BASE_URL;
export const ACTIVATE_MESSAGE = { type: 'PV_SKIP_WAITING' };

export interface WorkerLike {
  state: string;
  postMessage(msg: unknown): void;
  addEventListener(type: 'statechange', fn: () => void): void;
}
export interface RegistrationLike {
  waiting: WorkerLike | null;
  installing: WorkerLike | null;
  update(): Promise<unknown>;
  addEventListener(type: 'updatefound', fn: () => void): void;
}
export interface ContainerLike {
  controller: unknown;
  register(url: string, opts: { scope: string }): Promise<RegistrationLike>;
  addEventListener(type: 'controllerchange', fn: () => void): void;
}
export interface InstallPromptEvent {
  preventDefault(): void;
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
export interface EventHost {
  addEventListener(type: string, fn: (ev: unknown) => void): void;
}
export interface PwaEnv {
  production: boolean;
  container: ContainerLike | null;
  win: EventHost;
  isStandalone(): boolean;
  reload(): void;
  setTimer?(fn: () => void, ms: number): unknown;
}

export type UpdateState = 'none' | 'checking' | 'downloading' | 'ready' | 'applying';

export interface PwaSnapshot {
  installed: boolean;
  offlineReady: boolean;
  canInstallPrompt: boolean;
  updateState: UpdateState;
  message: string;
  production: boolean;
}

export class PwaController {
  updateState: UpdateState = 'none';
  installed: boolean;
  offlineReady = false;
  message = '';
  registered = false;

  private reg: RegistrationLike | null = null;
  private hadController = false;
  private deferred: InstallPromptEvent | null = null;
  private promptBusy = false;
  private reloaded = false;
  private activated = false;
  private listeners = new Set<() => void>();

  constructor(private env: PwaEnv) {
    this.installed = env.isStandalone();
    env.win.addEventListener('beforeinstallprompt', ev => {
      const promptEv = ev as InstallPromptEvent;
      promptEv.preventDefault();
      if (this.installed) return;
      this.deferred = promptEv;
      this.emit();
    });
    env.win.addEventListener('appinstalled', () => {
      this.installed = true;
      this.deferred = null;
      this.message = 'Puzzle Village installed!';
      this.emit();
    });
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  snapshot(): PwaSnapshot {
    return {
      installed: this.installed,
      offlineReady: this.offlineReady,
      canInstallPrompt: !!this.deferred && !this.installed,
      updateState: this.updateState,
      message: this.statusText(),
      production: this.env.production,
    };
  }

  async start(): Promise<void> {
    const c = this.env.container;
    if (!this.env.production || !c) return;
    this.hadController = !!c.controller;
    if (this.hadController) this.offlineReady = true;

    c.addEventListener('controllerchange', () => {
      const had = this.hadController;
      this.hadController = true;
      this.offlineReady = true;
      if (!had) {
        this.message = 'Offline cache ready.';
        this.emit();
        return;
      }
      if (this.reloaded) return;
      if (this.updateState === 'applying') {
        this.reloaded = true;
        this.env.reload();
        return;
      }
      this.activated = true;
      this.updateState = 'ready';
      this.message = 'Update ready. Tap Update App to reload.';
      this.emit();
    });

    try {
      const reg = await c.register(SW_URL, { scope: SW_SCOPE });
      this.reg = reg;
      this.registered = true;
      reg.addEventListener('updatefound', () => this.watch(reg.installing));
      if (reg.waiting && this.hadController) this.markReady();
      else this.watch(reg.installing);
      this.emit();
    } catch {
      this.registered = false;
      this.message = 'Offline caching unavailable in this browser.';
      this.emit();
    }
  }

  private watch(w: WorkerLike | null): void {
    if (!w) return;
    let wasActive = w.state === 'activated';
    if (this.updateState === 'none' && this.hadController) {
      this.updateState = 'downloading';
      this.emit();
    }
    const onState = () => {
      if (w.state === 'activated') {
        wasActive = true;
        this.offlineReady = true;
        this.emit();
        return;
      }
      if (w.state === 'installed') {
        if (this.hadController) this.markReady();
        else {
          this.offlineReady = true;
          this.message = 'Ready for offline play.';
          this.emit();
        }
      } else if (w.state === 'redundant' && !wasActive) {
        const s = this.updateState;
        if (s === 'applying' || s === 'downloading' || s === 'checking') {
          if (this.reg?.waiting && this.hadController) this.markReady();
          else {
            this.updateState = 'none';
            this.message = 'Update could not be installed. Try again online.';
            this.emit();
          }
        }
      }
    };
    w.addEventListener('statechange', onState);
    onState();
  }

  private markReady(): void {
    this.updateState = 'ready';
    this.message = 'Update ready. Tap Update App to reload (your save is preserved).';
    this.emit();
  }

  statusText(): string {
    if (this.message) return this.message;
    if (!this.env.production) return 'Install & offline cache activate in the production build.';
    if (this.offlineReady) return 'Cached & ready for offline play.';
    return 'Caching assets for offline play…';
  }

  async install(): Promise<void> {
    if (this.installed || this.promptBusy) return;
    const ev = this.deferred;
    if (!ev) {
      this.message = 'Use your browser menu: Install App or Add to Home Screen.';
      this.emit();
      return;
    }
    this.promptBusy = true;
    this.deferred = null;
    try {
      await ev.prompt();
      const choice = await ev.userChoice;
      if (choice.outcome === 'accepted') {
        this.installed = true;
        this.message = 'Puzzle Village installed!';
      } else {
        this.message = 'Install dismissed. You can install anytime from your browser menu.';
      }
    } catch {
      this.message = 'Use your browser menu: Install App or Add to Home Screen.';
    } finally {
      this.promptBusy = false;
      this.emit();
    }
  }

  async update(): Promise<void> {
    if (!this.env.production || !this.reg) {
      this.message = this.env.production
        ? 'Offline service worker unavailable in this browser.'
        : 'Updates apply to the production build.';
      this.emit();
      return;
    }
    if (this.updateState === 'checking' || this.updateState === 'applying' || this.updateState === 'downloading') return;
    if (this.updateState === 'ready') {
      this.apply();
      return;
    }
    this.updateState = 'checking';
    this.message = 'Checking for updates…';
    this.emit();
    try {
      await this.reg.update();
      if (this.updateState !== 'checking') return;
      const r = this.reg;
      if (r.waiting && this.hadController) this.markReady();
      else if (r.installing) {
        this.updateState = 'downloading';
        this.message = 'Downloading update…';
        this.watch(r.installing);
        this.emit();
      } else {
        this.updateState = 'none';
        this.message = 'You have the latest version.';
        this.emit();
      }
    } catch {
      if (this.updateState !== 'checking') return;
      this.updateState = 'none';
      this.message = 'Could not check for updates while offline.';
      this.emit();
    }
  }

  private apply(): void {
    if (this.activated && !this.reg?.waiting) {
      if (!this.reloaded) {
        this.reloaded = true;
        this.message = 'Reloading…';
        this.emit();
        this.env.reload();
      }
      return;
    }
    const w = this.reg?.waiting;
    if (!w) {
      this.updateState = 'none';
      this.message = 'You have the latest version.';
      this.emit();
      return;
    }
    this.updateState = 'applying';
    this.message = 'Applying update…';
    this.emit();
    try {
      w.postMessage(ACTIVATE_MESSAGE);
    } catch {
      this.updateState = 'ready';
      this.message = 'Update failed. Try again.';
      this.emit();
      return;
    }
    (this.env.setTimer ?? ((fn, ms) => setTimeout(fn, ms)))(() => {
      if (this.updateState === 'applying' && !this.reloaded) {
        this.updateState = this.reg?.waiting ? 'ready' : 'none';
        this.message = 'Update did not finish. Try again.';
        this.emit();
      }
    }, 10000);
  }
}

export function createBrowserPwa(): PwaController {
  const standalone = () =>
    (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches) ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;
  return new PwaController({
    production: import.meta.env.PROD,
    container: 'serviceWorker' in navigator ? (navigator.serviceWorker as unknown as ContainerLike) : null,
    win: window,
    isStandalone: standalone,
    reload: () => location.reload(),
  });
}
