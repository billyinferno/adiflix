import { useEffect, useState } from 'react';
import { getLogoPath } from '../lib/studio-logos';

interface UseStudioLogoResult {
    logoPath: string | undefined;
    isLoading: boolean;
    error: Error | undefined;
}

interface StudioLogoState {
    studioName: string | undefined;
    logoPath: string | undefined;
    error: Error | undefined;
}

export function useStudioLogo(studioName: string | undefined): UseStudioLogoResult {
    const [state, setState] = useState<StudioLogoState>({
        studioName,
        logoPath: undefined,
        error: undefined,
    });

    useEffect(() => {
        if (!studioName) {
            return;
        }

        let cancelled = false;

        getLogoPath(studioName)
            .then((path) => {
                if (cancelled) return;
                setState({ studioName, logoPath: path, error: undefined });
            })
            .catch((e) => {
                if (cancelled) return;
                setState({
                    studioName,
                    logoPath: undefined,
                    error: e instanceof Error ? e : new Error(String(e)),
                });
            });

        return () => {
            cancelled = true;
        };
    }, [studioName]);

    if (!studioName) {
        return { logoPath: undefined, isLoading: false, error: undefined };
    }

    const isCurrentStudio = state.studioName === studioName;

    return {
        logoPath: isCurrentStudio ? state.logoPath : undefined,
        isLoading: !isCurrentStudio,
        error: isCurrentStudio ? state.error : undefined,
    };
}