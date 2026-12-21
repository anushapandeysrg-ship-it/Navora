// Remembered per browser; shared by the sidebar and the Settings page.
import { useSyncExternalStore } from 'react';

const KEY = 'navora_sidebar_collapsed';
const listeners = new Set<() => void>();

const read = () => localStorage.getItem(KEY) === '1';
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useSidebarCollapsed() {
  const collapsed = useSyncExternalStore(subscribe, read);
  const setCollapsed = (value: boolean) => {
    localStorage.setItem(KEY, value ? '1' : '0');
    listeners.forEach((l) => l());
  };
  return [collapsed, setCollapsed] as const;
}
