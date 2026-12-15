import { describe, expect, it, vi } from 'vitest';
import {
  ACTIVATE_MESSAGE,
  PwaController,
  type ContainerLike,
  type EventHost,
  type RegistrationLike,
  type WorkerLike,
} from '../src/pwa/registerSW';

function makeEventHost(): EventHost & { fire(type: string, ev?: unknown): void } {
  const map = new Map<string, ((ev: unknown) => void)[]>();
  return {
    addEventListener(type, fn) {
      const list = map.get(type) ?? [];
      list.push(fn);
      map.set(type, list);
    },
    fire(type, ev = {}) {
      for (const fn of map.get(type) ?? []) fn(ev);
    },
  };
}

describe('PwaController lifecycle', () => {
  it('captures beforeinstallprompt and completes install cleanly on user action', async () => {
    const win = makeEventHost();
    const ctrl = new PwaController({
      production: true,
      container: null,
      win,
      isStandalone: () => false,
      reload: vi.fn(),
    });

    const prompt = vi.fn().mockResolvedValue(undefined);
    const preventDefault = vi.fn();
    win.fire('beforeinstallprompt', {
      preventDefault,
      prompt,
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    });

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(ctrl.snapshot().canInstallPrompt).toBe(true);

    await ctrl.install();
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(ctrl.installed).toBe(true);
  });

  it('tracks service worker updates and only reloads after explicit update action', async () => {
    const win = makeEventHost();
    const reload = vi.fn();
    const holder: { onControllerChange?: () => void } = {};
    const postMessage = vi.fn();

    const waitingWorker: WorkerLike = {
      state: 'installed',
      postMessage,
      addEventListener: vi.fn(),
    };
    const reg: RegistrationLike = {
      waiting: waitingWorker,
      installing: null,
      update: vi.fn().mockResolvedValue(undefined),
      addEventListener: vi.fn(),
    };
    const container: ContainerLike = {
      controller: {},
      register: vi.fn().mockResolvedValue(reg),
      addEventListener: (_type, fn) => {
        holder.onControllerChange = fn;
      },
    };

    const ctrl = new PwaController({
      production: true,
      container,
      win,
      isStandalone: () => false,
      reload,
    });

    await ctrl.start();
    expect(ctrl.updateState).toBe('ready');
    expect(reload).not.toHaveBeenCalled();

    await ctrl.update();
    expect(postMessage).toHaveBeenCalledWith(ACTIVATE_MESSAGE);
    expect(ctrl.updateState).toBe('applying');

    holder.onControllerChange?.();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
