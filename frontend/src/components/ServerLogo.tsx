import { useConfig, withBasePath } from '@pelagica/core';
import { getEffectiveTheme } from '../utils/effectiveTheme';
import { useTheme } from './theme-provider';
import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar';
import { cn } from '../lib/utils';

const ServerLogo = ({ className, fullLogo }: { className?: string, fullLogo?: boolean }) => {
    const { config } = useConfig();
    const { theme } = useTheme();
    const effectiveTheme = getEffectiveTheme(theme);
    const defaultLogo = withBasePath(effectiveTheme === 'dark' ? '/logo.svg' : '/logo-dark.svg');
    const fullLogoSrc = withBasePath('/logo-full.png');
    const configuredLogo =
        effectiveTheme === 'dark' ? config?.logoDarkUrl || '' : config?.logoLightUrl || '';
    const logoSrc = fullLogo ? fullLogoSrc : (configuredLogo || defaultLogo);

    return (
        <Avatar className={cn(className)}>
            <AvatarImage src={logoSrc} alt="logo" />
            <AvatarFallback className="rounded-md text-xs">AF</AvatarFallback>
        </Avatar>
    );
};

export default ServerLogo;
