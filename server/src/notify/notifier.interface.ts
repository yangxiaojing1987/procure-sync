import type { DemandNotifyPayload } from './notify.types.js';

export interface Notifier {
  notifyDemand(payload: DemandNotifyPayload): Promise<void>;
}

export const NOTIFIER = Symbol('NOTIFIER');
