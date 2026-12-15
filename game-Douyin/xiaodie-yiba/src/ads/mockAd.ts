import type { AdResult, AdScene } from './types';

export interface MockAdRequest {
  scene: AdScene;
  complete: (result: AdResult) => void;
}

type Listener = (request: MockAdRequest | null) => void;

let current: MockAdRequest | null = null;
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((fn) => fn(current));
}

export function subscribeMockAd(listener: Listener): () => void {
  listeners.add(listener);
  listener(current);
  return () => {
    listeners.delete(listener);
  };
}

export function requestMockAd(scene: AdScene): Promise<AdResult> {
  return new Promise<AdResult>((resolve) => {
    let settled = false;
    current = {
      scene,
      complete: (result) => {
        if (settled) return;
        settled = true;
        current = null;
        emit();
        resolve(result);
      },
    };
    emit();
  });
}

export function completeMockAd(completed: boolean) {
  if (current) current.complete(completed ? 'completed' : 'skipped');
}

export function hasActiveMockAd(): boolean {
  return !!current;
}
