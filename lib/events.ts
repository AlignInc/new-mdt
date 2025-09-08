// Simple app-wide event bus based on EventTarget
export const bus = new EventTarget();

export type ExportEventType = 'export:markdown' | 'export:json' | 'export:pdf' | 'export:word';

export function emitExport(type: ExportEventType) {
  bus.dispatchEvent(new CustomEvent(type));
}

