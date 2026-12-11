import { useEffect, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router';

export interface HistoryEntry {
    key: string;
    path: string;
    isPlayer: boolean;
}

class NavigationStackStore {
    private entries: HistoryEntry[] = [];
    private index = -1;
    private listeners = new Set<() => void>();
    private snapshot = { entries: this.entries, index: this.index };

    private emit() {
        this.snapshot = { entries: this.entries, index: this.index };
        this.listeners.forEach((l) => l());
    }

    subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    getSnapshot = () => this.snapshot;

    record(locationKey: string, fullPath: string) {
        const isPlayer = fullPath.startsWith('/play/');

        // If this locationKey already exists in stack, move pointer to it (browser back/forward sync)
        const existingIdx = this.entries.findIndex((e) => e.key === locationKey);
        if (existingIdx !== -1) {
            if (existingIdx !== this.index) {
                this.index = existingIdx;
                this.emit();
            }
            return;
        }

        // If we previously went back and then navigated to a new route, truncate forward history
        const base = this.entries.slice(0, this.index + 1);
        const current = base[base.length - 1];

        // Avoid duplicate consecutive entries on same path
        if (current && current.path === fullPath) {
            current.key = locationKey;
            current.isPlayer = isPlayer;
            this.emit();
            return;
        }

        this.entries = [...base, { key: locationKey, path: fullPath, isPlayer }];
        this.index = this.entries.length - 1;
        this.emit();
    }

    getBackTarget(): HistoryEntry | null {
        for (let i = this.index - 1; i >= 0; i--) {
            if (!this.entries[i].isPlayer) {
                return this.entries[i];
            }
        }
        return null;
    }

    getForwardTarget(): HistoryEntry | null {
        for (let i = this.index + 1; i < this.entries.length; i++) {
            if (!this.entries[i].isPlayer) {
                return this.entries[i];
            }
        }
        return null;
    }

    jumpTo(targetIndex: number) {
        if (targetIndex < 0 || targetIndex >= this.entries.length) return;
        this.index = targetIndex;
        this.emit();
    }

    getIndexOf(entry: HistoryEntry): number {
        return this.entries.indexOf(entry);
    }
}

export const navigationStack = new NavigationStackStore();

export function useTrackNavigation() {
    const location = useLocation();
    const fullPath = `${location.pathname}${location.search}`;

    useEffect(() => {
        navigationStack.record(location.key, fullPath);
    }, [location.key, fullPath]);
}

export function useAppNavigation() {
    const navigate = useNavigate();
    const snap = useSyncExternalStore(
        navigationStack.subscribe,
        navigationStack.getSnapshot,
        navigationStack.getSnapshot
    );

    const canGoBack = snap.index > 0 || Boolean(navigationStack.getBackTarget());
    const canGoForward = Boolean(navigationStack.getForwardTarget());

    const goback = () => {
        const target = navigationStack.getBackTarget();
        if (target) {
            const targetIdx = navigationStack.getIndexOf(target);
            navigationStack.jumpTo(targetIdx);
            navigate(target.path, { replace: true });
            return;
        }
        navigate(-1);
    };

    const goforward = () => {
        const target = navigationStack.getForwardTarget();
        if (target) {
            const targetIdx = navigationStack.getIndexOf(target);
            navigationStack.jumpTo(targetIdx);
            navigate(target.path, { replace: true });
            return;
        }
        navigate(1);
    };

    return { goback, goforward, canGoBack, canGoForward };
}