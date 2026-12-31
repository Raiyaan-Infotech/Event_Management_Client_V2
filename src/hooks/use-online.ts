import { useSyncExternalStore } from 'react';
import { onlineManager } from '@tanstack/react-query';

const subscribe = (changed: () => void) => onlineManager.subscribe(changed);

/** Whether there is internet: the same answer React Query uses to stop and start its polling. */
export const useOnline = () => useSyncExternalStore(subscribe, () => onlineManager.isOnline(), () => true);
