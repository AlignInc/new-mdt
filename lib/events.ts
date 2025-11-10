// Simple app-wide event bus based on EventTarget
export const bus = new EventTarget();

export type ExportEventType = 'export:markdown' | 'export:json' | 'export:pdf' | 'export:word';
export type ScrollEventType = 'scroll:top' | 'scroll:latest';

export function emitExport(type: ExportEventType) {
  bus.dispatchEvent(new CustomEvent(type));
}

export function emitScroll(type: ScrollEventType) {
  bus.dispatchEvent(new CustomEvent(type));
}

export const emitScrollToTop = () => emitScroll('scroll:top');
export const emitScrollToLatest = () => emitScroll('scroll:latest');
