import { useState, useRef, useEffect, useLayoutEffect, type ChangeEvent, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router';
import {
    ChartLine,
    Check,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ChevronsUpDown,
    Copy,
    DotIcon,
    ExternalLink,
    Fingerprint,
    Globe,
    House,
    ImageIcon,
    Laptop,
    KeyRound,
    LogIn,
    LogOut,
    Minus,
    Moon,
    Pencil,
    Search,
    Settings2,
    ShieldUser,
    Square,
    Sun,
    Telescope,
    TriangleAlert,
    X,
    Info,
    Dices,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuSubTrigger,
    DropdownMenuPortal,
} from '@/components/ui/dropdown-menu';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from '@/components/ui/command';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { getRandomItem, getUserId, useAppNavigation, useCurrentUser } from '@pelagica/core';
import { useUserViews } from '@pelagica/core';
import { useConfig } from '@pelagica/core';
import { useTheme } from '@/components/theme-provider';
import { logout } from '@pelagica/core';
import { getUserProfileImageUrl } from '@pelagica/core';
import { isSupportedLibrary } from '../utils/itemTypes';
import { DynamicIcon, type IconName } from 'lucide-react/dynamic';
import { useTranslation } from 'react-i18next';
import i18n from 'i18next';
import { useUpdateUserConfiguration } from '@pelagica/core';
import { useAuthorizeQuickConnect } from '@pelagica/core';
import { useSeerrLoginStatus } from '@pelagica/core';
import { useSeerrLogout } from '@pelagica/core';
import { useUploadUserImage } from '@pelagica/core';
import { SeerrLoginDialog } from '@/components/SeerrLoginDialog';
import { ChangePasswordDialog } from '@/components/ChangePasswordDialog';
import { AvatarCropDialog } from '@/components/AvatarCropDialog';
import { toast } from 'sonner';
import { iso6392 } from 'iso-639-2';
import { cn } from '@/lib/utils';
import { useQueryClient } from '@tanstack/react-query';
import { SUPPORTED_LANGUAGES } from '@pelagica/core/i18n';
import {
    isDesktopApp,
    isMacOS,
    getAppIconOptions,
    getAppIcon,
    setAppIcon,
    minimiseWindow,
    toggleMaximiseWindow,
    isWindowMaximised,
    closeWindow,
    onWindowMaximiseChange,
    openExternalUrl,
} from '../utils/desktopApp';
import { ExternalAnchor } from './ExternalAnchor';
import JellyfinLibraryIcon from '@/components/JellyfinLibraryIcon';
import { VERSION } from '../utils/version.ts';
import ServerLogo from './ServerLogo';
import { getItemUrl } from '@/utils/itemUrl.ts';

const noDragStyle = { '--wails-draggable': 'no-drag' } as CSSProperties;

const DesktopClock = ({
    className,
    style,
}: {
    className?: string;
    style?: CSSProperties;
}) => {
    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        const update = () => setNow(new Date());
        const intervalId = window.setInterval(update, 1000);
        window.addEventListener('focus', update);
        document.addEventListener('visibilitychange', update);
        return () => {
            window.clearInterval(intervalId);
            window.removeEventListener('focus', update);
            document.removeEventListener('visibilitychange', update);
        };
    }, []);

    return (
        <div className={className} style={style}>
            {now.toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
            })}
        </div>
    );
};

interface PillRect {
    left: number;
    top: number;
    width: number;
    height: number;
    visible: boolean;
}

const lastPillRects: Record<'desktop' | 'mobile', PillRect | null> = {
    desktop: null,
    mobile: null,
};

const applyPillRect = (pill: HTMLSpanElement, rect: PillRect) => {
    pill.style.transform = `translateX(${rect.left}px)`;
    pill.style.top = `${rect.top}px`;
    pill.style.width = `${rect.width}px`;
    pill.style.height = `${rect.height}px`;
    pill.style.opacity = rect.visible ? '1' : '0';
};

const SlidingNav = ({
    navId,
    activeKey,
    className,
    children,
}: {
    navId: 'desktop' | 'mobile';
    activeKey: string;
    className?: string;
    children: ReactNode;
}) => {
    const navRef = useRef<HTMLElement>(null);
    const pillRef = useRef<HTMLSpanElement>(null);
    const hasMeasuredRef = useRef(false);

    useLayoutEffect(() => {
        const nav = navRef.current;
        const pill = pillRef.current;
        if (!nav || !pill) return;

        let rafId: number | null = null;

        const measure = () => {
            const activeEl = nav.querySelector<HTMLElement>('[data-active="true"]');
            if (!activeEl || activeEl.offsetWidth === 0) {
                pill.style.opacity = '0';
                if (hasMeasuredRef.current) {
                    const prev = lastPillRects[navId];
                    if (prev) lastPillRects[navId] = { ...prev, visible: false };
                }
                return;
            }

            const nextRect: PillRect = {
                left: activeEl.offsetLeft,
                top: activeEl.offsetTop,
                width: activeEl.offsetWidth,
                height: activeEl.offsetHeight,
                visible: true,
            };

            const prevRect = lastPillRects[navId];
            if (!hasMeasuredRef.current && prevRect) {
                pill.style.transition = 'none';
                applyPillRect(pill, prevRect);
                void pill.offsetWidth;
                hasMeasuredRef.current = true;
                lastPillRects[navId] = nextRect;
                rafId = requestAnimationFrame(() => {
                    pill.style.transition = '';
                    applyPillRect(pill, nextRect);
                });
                return;
            }

            if (!hasMeasuredRef.current) {
                pill.style.transition = 'none';
                applyPillRect(pill, nextRect);
                void pill.offsetWidth;
                pill.style.transition = '';
                hasMeasuredRef.current = true;
                lastPillRects[navId] = nextRect;
                return;
            }

            pill.style.transition = '';
            applyPillRect(pill, nextRect);
            lastPillRects[navId] = nextRect;
        };

        measure();

        const observer = new ResizeObserver(measure);
        observer.observe(nav);
        return () => {
            observer.disconnect();
            if (rafId !== null) cancelAnimationFrame(rafId);
        };
    }, [navId, activeKey, children]);

    return (
        <nav ref={navRef} className={cn('relative items-center gap-0.5', className)}>
            <span
                ref={pillRef}
                aria-hidden="true"
                className="pointer-events-none absolute left-0 rounded-full bg-adiflix opacity-0 transition-[transform,width,height,opacity] duration-300 ease-out"
            />
            {children}
        </nav>
    );
};

const AuthorizeQuickConnectDialog = ({
    onAuthorize,
    isLoading,
    hasSuccess,
    hasError,
    onReset,
}: {
    onAuthorize: (code: string) => void;
    onReset: () => void;
    isLoading: boolean;
    hasSuccess: boolean;
    hasError: boolean;
}) => {
    const { t } = useTranslation('sidebar');
    const [code, setCode] = useState('');
    const [open, setOpen] = useState(false);
    const authorizedCodeRef = useRef<string | null>(null);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const successTimeoutRef = useRef<any | null>(null);
    const prevErrorRef = useRef(false);
    const prevOpenRef = useRef(false);

    useEffect(() => {
        if (prevOpenRef.current && !open) {
            queueMicrotask(() => {
                setCode('');
                authorizedCodeRef.current = null;
                prevErrorRef.current = false;
                if (successTimeoutRef.current) {
                    clearTimeout(successTimeoutRef.current);
                    successTimeoutRef.current = null;
                }
            });
        }
        prevOpenRef.current = open;
    }, [open]);

    useEffect(() => {
        if (code.length === 6 && !hasSuccess && !isLoading && authorizedCodeRef.current !== code) {
            authorizedCodeRef.current = code;
            onAuthorize(code);
        }
    }, [code, onAuthorize, hasSuccess, isLoading]);

    useEffect(() => {
        if (hasSuccess && !successTimeoutRef.current) {
            successTimeoutRef.current = setTimeout(() => {
                setOpen(false);
                successTimeoutRef.current = null;
            }, 1500);
        }
    }, [hasSuccess]);

    useEffect(() => {
        if (hasError && !prevErrorRef.current && code.length === 6) {
            queueMicrotask(() => {
                setCode('');
                authorizedCodeRef.current = null;
            });
        }
        prevErrorRef.current = hasError;
    }, [hasError, code.length]);

    return (
        <Dialog
            open={open}
            onOpenChange={(nextOpen) => {
                if (nextOpen) onReset();
                setOpen(nextOpen);
            }}
        >
            <DialogTrigger asChild>
                <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                    <Fingerprint className="text-muted-foreground" />
                    {t('quick_connect')}
                </DropdownMenuItem>
            </DialogTrigger>
            <DialogContent className="max-h-[80vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{t('authorize_quick_connect')}</DialogTitle>
                </DialogHeader>
                <p className="text-sm text-muted-foreground mb-4">
                    {t('enter_quick_connect_code')}
                </p>
                <div className="flex justify-center max-w-full overflow-hidden">
                    <InputOTP
                        maxLength={6}
                        onChange={setCode}
                        value={code}
                        disabled={isLoading || hasSuccess}
                    >
                        <InputOTPGroup className="gap-0 sm:gap-2 sm:*:data-[slot=input-otp-slot]:rounded-md sm:*:data-[slot=input-otp-slot]:border">
                            <InputOTPSlot index={0} />
                            <InputOTPSlot index={1} />
                            <InputOTPSlot index={2} />
                        </InputOTPGroup>
                        <div
                            role="separator"
                            className="text-muted-foreground hidden sm:inline-flex"
                        >
                            <DotIcon />
                        </div>
                        <InputOTPGroup className="gap-0 sm:gap-2 sm:*:data-[slot=input-otp-slot]:rounded-md sm:*:data-[slot=input-otp-slot]:border">
                            <InputOTPSlot index={3} />
                            <InputOTPSlot index={4} />
                            <InputOTPSlot index={5} />
                        </InputOTPGroup>
                    </InputOTP>
                </div>
                {hasError && (
                    <p className="text-sm mt-4 text-destructive text-center flex items-center justify-center gap-2">
                        <TriangleAlert size={16} />
                        {t('quick_connect_authorization_failed')}
                    </p>
                )}
                {hasSuccess && (
                    <p className="text-sm mt-4 text-primary text-center flex items-center justify-center gap-2">
                        <Check size={16} />
                        {t('quick_connect_authorized')}
                    </p>
                )}
            </DialogContent>
        </Dialog>
    );
};

const LanguageCombobox = ({
    onSelect,
    selected,
    open,
    onOpenChange,
}: {
    onSelect: (code: string) => void;
    selected: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) => {
    const { t } = useTranslation('sidebar');
    return (
        <Popover open={open} onOpenChange={onOpenChange}>
            <PopoverTrigger asChild>
                <Button variant="outline" role="combobox" className="w-full justify-between">
                    {iso6392.find((l) => l.iso6392T === selected || l.iso6392B === selected)
                        ? `${iso6392.find((l) => l.iso6392T === selected || l.iso6392B === selected)!.name} (${selected})`
                        : t('select_language')}
                    <ChevronsUpDown className="opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-70 max-w-full p-0">
                <Command>
                    <CommandInput placeholder="Search language..." className="h-9" />
                    <CommandList>
                        <CommandEmpty>No language found.</CommandEmpty>
                        <CommandGroup>
                            {iso6392
                                .slice()
                                .sort((a, b) => a.name.localeCompare(b.name))
                                .map((lang) => {
                                    const code = lang.iso6392T || lang.iso6392B;
                                    return (
                                        <CommandItem
                                            key={code}
                                            value={lang.name}
                                            onSelect={() => onSelect(code)}
                                        >
                                            {lang.name} ({code})
                                            <Check
                                                className={cn(
                                                    'ml-auto',
                                                    selected === code ? 'opacity-100' : 'opacity-0'
                                                )}
                                            />
                                        </CommandItem>
                                    );
                                })}
                        </CommandGroup>
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    );
};

const UserMenu = () => {
    const { t } = useTranslation('sidebar');
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { theme, setTheme } = useTheme();
    const { data: user } = useCurrentUser();
    const updateUserConfiguration = useUpdateUserConfiguration();
    const [audioLanguageOpen, setAudioLanguageOpen] = useState(false);
    const [subtitleLanguageOpen, setSubtitleLanguageOpen] = useState(false);
    const authorizeQuickConnect = useAuthorizeQuickConnect();
    const [quickConnectLoading, setQuickConnectLoading] = useState(false);
    const [quickConnectSuccess, setQuickConnectSuccess] = useState(false);
    const [quickConnectError, setQuickConnectError] = useState(false);
    const { config } = useConfig();
    const { data: isSeerrLoggedIn } = useSeerrLoginStatus();
    const seerrLogout = useSeerrLogout();
    const [appIconOptions, setAppIconOptions] = useState<string[]>([]);
    const [selectedAppIcon, setSelectedAppIcon] = useState<string | null>(null);
    const uploadUserImage = useUploadUserImage();
    const avatarInputRef = useRef<HTMLInputElement>(null);
    const [avatarCropFile, setAvatarCropFile] = useState<File | null>(null);

    useEffect(() => {
        if (!isDesktopApp()) return;
        getAppIconOptions().then(setAppIconOptions);
        getAppIcon().then(setSelectedAppIcon);
    }, []);

    const handleSelectAppIcon = (name: string) => {
        setSelectedAppIcon(name);
        setAppIcon(name);
    };

    const onAuthorizeQuickConnect = (code: string) => {
        setQuickConnectLoading(true);
        setQuickConnectSuccess(false);
        setQuickConnectError(false);
        authorizeQuickConnect
            .mutateAsync({ code })
            .then(() => {
                setQuickConnectLoading(false);
                setQuickConnectSuccess(true);
            })
            .catch((err) => {
                if (err?.response?.status === 500) {
                    setQuickConnectLoading(false);
                    setQuickConnectSuccess(true);
                } else {
                    setQuickConnectLoading(false);
                    setQuickConnectError(true);
                }
            });
    };

    if (!user?.Id) return null;

    const profileImageUrl = getUserProfileImageUrl(user.Id, user.PrimaryImageTag);
    const userName = user?.Name || t('unknown_user');
    const isAdmin = user?.Policy?.IsAdministrator;
    const initials = userName
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase();

    const onAvatarFileSelected = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file || !user.Id) return;
        if (!file.type.startsWith('image/')) {
            toast.error(t('avatar_invalid_file'));
            return;
        }
        setAvatarCropFile(file);
    };

    const onAvatarCropped = (cropped: File) => {
        if (!user.Id) return;
        uploadUserImage.mutate(
            { userId: user.Id, file: cropped },
            {
                onSuccess: () => {
                    setAvatarCropFile(null);
                    toast.success(t('avatar_updated'));
                },
                onError: () => toast.error(t('avatar_update_failed')),
            }
        );
    };

    return (
        <>
            <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={onAvatarFileSelected}
            />
            <AvatarCropDialog
                file={avatarCropFile}
                userName={userName}
                isUploading={uploadUserImage.isPending}
                onCancel={() => setAvatarCropFile(null)}
                onConfirm={onAvatarCropped}
            />
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" className="flex items-center gap-2 px-2 rounded-full">
                        <Avatar className="h-6 w-6 rounded-lg">
                            <AvatarImage src={profileImageUrl} alt={userName} />
                            <AvatarFallback className="rounded-full text-xs">
                                {initials}
                            </AvatarFallback>
                        </Avatar>
                        <span className="hidden sm:block text-sm font-medium max-w-32 truncate">
                            {userName}
                        </span>
                        <ChevronDown className="h-3.5 w-3.5 opacity-50" />
                    </Button>
                </DropdownMenuTrigger>

                <DropdownMenuContent align="end" className="w-56 rounded-lg">
                    <DropdownMenuLabel className="p-0 font-normal">
                        <div className="flex items-center gap-2 px-1 py-1.5">
                            <button
                                type="button"
                                className="group relative shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait"
                                onClick={() => avatarInputRef.current?.click()}
                                disabled={uploadUserImage.isPending}
                                aria-label={t('change_avatar')}
                                title={t('change_avatar')}
                            >
                                <Avatar className="h-8 w-8 rounded-full">
                                    <AvatarImage src={profileImageUrl} alt={userName} />
                                    <AvatarFallback className="rounded-lg text-xs">
                                        {initials}
                                    </AvatarFallback>
                                </Avatar>
                                <span
                                    className={cn(
                                        'absolute inset-0 flex items-center justify-center rounded-lg bg-black/50 text-white transition-opacity',
                                        uploadUserImage.isPending
                                            ? 'opacity-100'
                                            : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                                    )}
                                >
                                    {uploadUserImage.isPending ? (
                                        <Spinner className="size-3.5" />
                                    ) : (
                                        <Pencil className="size-3.5" />
                                    )}
                                </span>
                            </button>
                            <span className="truncate text-sm font-medium">{userName}</span>
                        </div>
                    </DropdownMenuLabel>

                    <DropdownMenuSeparator />

                    {/* Theme */}
                    <DropdownMenuSub>
                        <DropdownMenuSubTrigger>
                            {theme === 'light' ? (
                                <Sun className="text-muted-foreground" />
                            ) : theme === 'dark' ? (
                                <Moon className="text-muted-foreground" />
                            ) : (
                                <Laptop className="text-muted-foreground" />
                            )}
                            {t('theme')}
                        </DropdownMenuSubTrigger>
                        <DropdownMenuPortal>
                            <DropdownMenuSubContent>
                                <DropdownMenuItem onClick={() => setTheme('light')}>
                                    <Sun className="text-muted-foreground" />
                                    {t('light')}
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setTheme('dark')}>
                                    <Moon className="text-muted-foreground" />
                                    {t('dark')}
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setTheme('system')}>
                                    <Laptop className="text-muted-foreground" />
                                    {t('system')}
                                </DropdownMenuItem>
                            </DropdownMenuSubContent>
                        </DropdownMenuPortal>
                    </DropdownMenuSub>

                    {/* Language */}
                    <DropdownMenuSub>
                        <DropdownMenuSubTrigger>
                            <Globe className="text-muted-foreground" />
                            {t('language')}
                        </DropdownMenuSubTrigger>
                        <DropdownMenuPortal>
                            <DropdownMenuSubContent>
                                {SUPPORTED_LANGUAGES.map(({ code, Flag, label }) => (
                                    <DropdownMenuItem
                                        key={code}
                                        onClick={() => i18n.changeLanguage(code)}
                                    >
                                        <span className="inline-block w-6 h-4 shrink-0 overflow-hidden">
                                            <Flag style={{ width: '100%', height: '100%' }} />
                                        </span>
                                        {label}
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuSubContent>
                        </DropdownMenuPortal>
                    </DropdownMenuSub>

                    {/* App Icon (desktop app and macOS only) */}
                    {isDesktopApp() && isMacOS() && appIconOptions.length > 0 && (
                        <DropdownMenuSub>
                            <DropdownMenuSubTrigger>
                                <ImageIcon className="text-muted-foreground" />
                                {t('app_icon')}
                            </DropdownMenuSubTrigger>
                            <DropdownMenuPortal>
                                <DropdownMenuSubContent>
                                    {appIconOptions.map((name) => (
                                        <DropdownMenuItem
                                            key={name}
                                            onClick={() => handleSelectAppIcon(name)}
                                        >
                                            <img
                                                src={`appicons/${name}.png`}
                                                alt={t(`app_icon_${name}`)}
                                                height={32}
                                                width={32}
                                            />
                                            {t(`app_icon_${name}`)}
                                            {selectedAppIcon === name && (
                                                <Check className="ml-auto h-4 w-4" />
                                            )}
                                        </DropdownMenuItem>
                                    ))}
                                </DropdownMenuSubContent>
                            </DropdownMenuPortal>
                        </DropdownMenuSub>
                    )}

                    {/* Preferences */}
                    <Dialog>
                        <DialogTrigger asChild>
                            <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                                <Settings2 className="text-muted-foreground" />
                                {t('preferences')}
                            </DropdownMenuItem>
                        </DialogTrigger>
                        <DialogContent className="max-h-[80vh] overflow-y-auto">
                            <DialogHeader>
                                <DialogTitle>{t('preferences')}</DialogTitle>
                            </DialogHeader>
                            <div>
                                <Label className="mb-2 text-sm font-medium">
                                    {t('audio_language_preference')}
                                </Label>
                                <LanguageCombobox
                                    selected={user.Configuration?.AudioLanguagePreference || ''}
                                    onSelect={(code) => {
                                        updateUserConfiguration.mutate({
                                            userId: user.Id!,
                                            playbackPreferences: { AudioLanguagePreference: code },
                                        });
                                        setAudioLanguageOpen(false);
                                    }}
                                    open={audioLanguageOpen}
                                    onOpenChange={setAudioLanguageOpen}
                                />
                            </div>
                            <div>
                                <Label className="mb-2 text-sm font-medium">
                                    {t('subtitle_language_preference')}
                                </Label>
                                <LanguageCombobox
                                    selected={user.Configuration?.SubtitleLanguagePreference || ''}
                                    onSelect={(code) => {
                                        updateUserConfiguration.mutate({
                                            userId: user.Id!,
                                            playbackPreferences: {
                                                SubtitleLanguagePreference: code,
                                            },
                                        });
                                        setSubtitleLanguageOpen(false);
                                    }}
                                    open={subtitleLanguageOpen}
                                    onOpenChange={setSubtitleLanguageOpen}
                                />
                            </div>
                        </DialogContent>
                    </Dialog>

                    <DropdownMenuSeparator />

                    {config?.seerrUrl && (
                        <>
                            <DropdownMenuSub>
                                <DropdownMenuSubTrigger
                                    className={
                                        isSeerrLoggedIn === false
                                            ? 'text-amber-500 focus:text-amber-500 data-[state=open]:text-amber-500'
                                            : undefined
                                    }
                                >
                                    {isSeerrLoggedIn === false ? (
                                        <TriangleAlert className="text-amber-500" />
                                    ) : (
                                        <Telescope className="text-muted-foreground" />
                                    )}
                                    {isSeerrLoggedIn === false
                                        ? t('seerr_not_connected')
                                        : t('seerr_connected')}
                                </DropdownMenuSubTrigger>
                                <DropdownMenuPortal>
                                    <DropdownMenuSubContent>
                                        <DropdownMenuItem asChild>
                                            <ExternalAnchor
                                                href={config.seerrUrl}
                                                className="flex items-center gap-2"
                                            >
                                                <ExternalLink />
                                                {t('seerr_open')}
                                            </ExternalAnchor>
                                        </DropdownMenuItem>
                                        {isSeerrLoggedIn === false ? (
                                            <SeerrLoginDialog
                                                trigger={
                                                    <DropdownMenuItem
                                                        onSelect={(e) => e.preventDefault()}
                                                    >
                                                        <LogIn className="text-muted-foreground" />
                                                        {t('seerr_login_action')}
                                                    </DropdownMenuItem>
                                                }
                                            />
                                        ) : (
                                            <DropdownMenuItem
                                                onClick={() =>
                                                    seerrLogout.mutate(undefined, {
                                                        onSuccess: () =>
                                                            toast.success(
                                                                t('seerr_logout_success')
                                                            ),
                                                    })
                                                }
                                            >
                                                <LogOut className="text-muted-foreground" />
                                                {t('seerr_logout_action')}
                                            </DropdownMenuItem>
                                        )}
                                    </DropdownMenuSubContent>
                                </DropdownMenuPortal>
                            </DropdownMenuSub>
                        </>
                    )}

                    <ChangePasswordDialog
                        trigger={
                            <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                                <KeyRound className="text-muted-foreground" />
                                {t('change_password')}
                            </DropdownMenuItem>
                        }
                    />

                    <AuthorizeQuickConnectDialog
                        onAuthorize={onAuthorizeQuickConnect}
                        isLoading={quickConnectLoading}
                        hasSuccess={quickConnectSuccess}
                        hasError={quickConnectError}
                        onReset={() => {
                            setQuickConnectLoading(false);
                            setQuickConnectSuccess(false);
                            setQuickConnectError(false);
                        }}
                    />

                    {isAdmin && (
                        <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem asChild>
                                <Link to="/admin">
                                    <ShieldUser className="text-muted-foreground" />
                                    {t('admin_dashboard')}
                                </Link>
                            </DropdownMenuItem>
                        </>
                    )}

                    <DropdownMenuSeparator />
                    <DropdownMenuItem>
                        <Info />
                        Adiflix {VERSION}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                        onClick={() => {
                            logout(queryClient).then(() => {
                                navigate('/login', { replace: true });
                            });
                        }}
                    >
                        <LogOut />
                        {t('logout')}
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </>
    );
};

const TopBar = ({ overlay = false }: { overlay?: boolean }) => {
    const { t } = useTranslation('sidebar');
    const { config } = useConfig();
    const { data: views } = useUserViews();
    const [scrolled, setScrolled] = useState(false);
    const [isOpeningRandom, setIsOpeningRandom] = useState(false);
    const isDesktop = isDesktopApp();
    const isWindowsOrLinux = isDesktop && !isMacOS();
    const [isMaximised, setIsMaximised] = useState(false);

    // get current location and search params to identify which navigation
    // is currently active?
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();

    const currentPath = location.pathname;
    const activeLibraryId = searchParams.get('library');
    
    const handleOpenRandomItem = async () => {
        if (isOpeningRandom) return;

        const userId = getUserId() || undefined;
        if (!userId) return;

        setIsOpeningRandom(true);
        try {
            const item = await getRandomItem(userId);
            if (!item?.Id) return;

            const itemPath = getItemUrl(item.Type, item.Id, item.MediaType) ?? `/item/${item.Id}`;
            navigate(itemPath);
        } catch (err) {
            console.error('Failed to open random item:', err);
        } finally {
            setIsOpeningRandom(false);
        }
    };

    // Helper function to determine whether a nav item is currently active
    const isNavActive = (path: string, libraryId?: string) => {
        if (libraryId) {
            return currentPath === path && activeLibraryId === libraryId;
        }
        return currentPath === path;
    };

    const navItemClass = (active: boolean) =>
        cn(
            'relative z-10 rounded-full',
            active && 'text-white hover:text-white hover:bg-transparent dark:hover:bg-transparent'
        );

    const activeNavKey = `${currentPath}|${activeLibraryId ?? ''}`;

    useEffect(() => {
        const handleScroll = () => {
            setScrolled(window.scrollY > 20);
        };

        handleScroll();

        window.addEventListener('scroll', handleScroll);

        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    useEffect(() => {
        if (!isWindowsOrLinux) return;
        isWindowMaximised().then(setIsMaximised);
        return onWindowMaximiseChange(setIsMaximised);
    }, [isWindowsOrLinux]);

    const libraries = views?.Items?.filter(isSupportedLibrary) ?? [];

    const validLinks = config?.links?.filter((l) => l.url && l.text) ?? [];
    
    const { goback, goforward } = useAppNavigation();

    return (
        <header
            className={cn(
                'fixed top-0 z-50 w-full h-17 flex items-center justify-center',
                isWindowsOrLinux ? 'pointer-events-auto' : 'pointer-events-none'
            )}
            style={
                isWindowsOrLinux ? ({ '--wails-draggable': 'drag' } as CSSProperties) : undefined
            }
        >
            {overlay && !scrolled && (
                <div className="pointer-events-none absolute inset-0 -bottom-5 bg-linear-to-b from-background/70 to-transparent" />
            )}

            {isDesktop && isMacOS() && (
                <div
                    className={cn(
                        'pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 h-11 w-21 rounded-full border transition-all duration-300',
                        !overlay || scrolled
                            ? 'border-border bg-background/60 backdrop-blur shadow-sm'
                            : 'border-white/10 bg-background/20 backdrop-blur-md'
                    )}
                />
            )}

            {isDesktop && (
                <div
                    className={cn(
                        'pointer-events-auto absolute top-1/2 -translate-y-1/2 flex h-11 items-center px-1 w-full md:w-auto rounded-full transition-all duration-300 border',
                        'justify-between md:justify-start gap-0.5',
                        isMacOS() ? 'right-2' : 'left-2',
                        !overlay || scrolled
                            ? 'border-border bg-background/60 backdrop-blur shadow-sm'
                            : 'border-white/10 bg-background/20 backdrop-blur-md'
                    )}
                    style={noDragStyle}
                >
                    <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={goback}
                        className="h-9 w-9 rounded-l-full"
                    >
                        <ChevronLeft />
                    </Button>
                    <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={goforward}
                        className="h-9 w-9 rounded-r-full"
                    >
                        <ChevronRight />
                    </Button>
                </div>
            )}

            {isWindowsOrLinux && (
                <div
                    className={cn(
                        'pointer-events-auto absolute right-2 top-1/2 -translate-y-1/2 flex h-11 items-center px-1 rounded-full transition-all duration-300 border gap-0.5',
                        !overlay || scrolled
                            ? 'border-border bg-background/60 backdrop-blur shadow-sm'
                            : 'border-white/10 bg-background/20 backdrop-blur-md'
                    )}
                    style={noDragStyle}
                >
                    <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => minimiseWindow()}
                        className="h-9 w-9 rounded-l-full"
                    >
                        <Minus className="h-4 w-4" />
                    </Button>
                    <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => toggleMaximiseWindow()}
                        className="h-9 w-9 rounded-none"
                    >
                        {isMaximised ? (
                            <Copy className="h-3.5 w-3.5" />
                        ) : (
                            <Square className="h-3.5 w-3.5" />
                        )}
                    </Button>
                    <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => closeWindow()}
                        className="h-9 w-9 rounded-r-full hover:bg-destructive hover:text-white"
                    >
                        <X className="h-4 w-4" />
                    </Button>
                </div>
            )}

            {(!isDesktop && currentPath !== '/') && (
                <div
                    className={cn(
                        'pointer-events-auto absolute top-1/2 -translate-y-1/2 flex h-11 items-center px-1 w-full md:w-auto rounded-full transition-all duration-300 border',
                        'justify-between md:justify-start gap-0.5',
                        'left-6 sm:left-12',
                        !overlay || scrolled
                            ? 'border-border bg-background/60 backdrop-blur shadow-sm'
                            : 'border-white/10 bg-background/20 backdrop-blur-md',
                        'hidden md:flex'
                    )}
                    style={noDragStyle}
                >
                    <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={goback}
                        className="h-9 w-9 rounded-l-full"
                    >
                        <ChevronLeft />
                    </Button>
                    <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={goforward}
                        className="h-9 w-9 rounded-r-full"
                    >
                        <ChevronRight />
                    </Button>
                </div>
            )}

            <div
                className={cn(
                    'pointer-events-auto relative flex h-11 items-center px-2 sm:px-4 mx-3 w-full md:w-auto rounded-full transition-all duration-300 border',
                    'justify-between md:justify-start gap-1 md:gap-2',
                    !overlay || scrolled
                        ? 'border-border bg-background/60 backdrop-blur shadow-sm'
                        : 'border-white/10 bg-background/20 backdrop-blur-md'
                )}
                style={noDragStyle}
            >
                <div className="flex items-center gap-1 md:gap-2">
                    {/* Back button  */}
                    {currentPath !== '/' && (
                        <Button
                            size="icon-sm"
                            variant="ghost"
                            onClick={goback}
                            className="md:hidden h-9 w-9 rounded-full"
                        >
                            <ChevronLeft />
                        </Button>
                    )}

                    {/* Logo */}
                    {config?.showLogoInTopBar !== false && (
                        <Link to="/" className="hidden md:flex items-center shrink-0">
                            <ServerLogo className="h-6 w-18 p-0.5 rounded-md" fullLogo={true} />
                        </Link>
                    )}

                    {config?.showLogoInTopBar !== false && (
                        <Link to="/" className="flex md:hidden items-center shrink-0">
                            <ServerLogo className="h-9 w-9 p-0.5 rounded-md" />
                        </Link>
                    )}

                    {/* Desktop nav */}
                    <SlidingNav navId="desktop" activeKey={activeNavKey} className="hidden md:flex">
                        <Button
                            asChild
                            variant="ghost"
                            data-active={isNavActive('/') ? 'true' : undefined}
                            className={navItemClass(isNavActive('/'))}
                            size="sm"
                        >
                            <Link to="/">
                                <House className="h-4 w-4" />
                                {t('home')}
                            </Link>
                        </Button>

                        {/* loop thru libraries and create buttons for each library */}
                        {libraries.map((library) => {
                            const active = isNavActive('/library', library.Id);
                            return (
                                <Button
                                    asChild
                                    variant="ghost"
                                    data-active={active ? 'true' : undefined}
                                    className={navItemClass(active)}
                                    size="sm"
                                    key={library.Id}
                                >
                                    <Link to={`/library?library=${library.Id}`}>
                                        <JellyfinLibraryIcon libraryType={library.CollectionType} />
                                        {library.Name}
                                    </Link>
                                </Button>
                            );
                        })}

                        <Button
                            asChild
                            variant="ghost"
                            data-active={isNavActive('/search') ? 'true' : undefined}
                            className={navItemClass(isNavActive('/search'))}
                            size="sm"
                        >
                            <Link to="/search">
                                <Search className="h-4 w-4" />
                                {t('search')}
                            </Link>
                        </Button>
                        
                        <Button
                            key="random"
                            variant="ghost"
                            size="sm"
                            onClick={handleOpenRandomItem}
                            disabled={isOpeningRandom}
                            className="relative z-10 rounded-full"
                        >
                            <Dices className="h-4 w-4" />
                            Random
                        </Button>

                        {config?.streamystatsUrl && config?.showStreamystatsButton && (
                            <Button
                                variant="ghost"
                                size="sm"
                                data-active={isNavActive('/streamystats') ? 'true' : undefined}
                                onClick={() =>
                                    config.streamystatsUrl &&
                                    openExternalUrl(config.streamystatsUrl)
                                }
                                className={cn(
                                    'cursor-pointer',
                                    navItemClass(isNavActive('/streamystats'))
                                )}
                            >
                                <ChartLine className="h-4 w-4" />
                                Streamystats
                            </Button>
                        )}

                        {validLinks.map((link, i) => (
                            <Button
                                key={i}
                                variant="ghost"
                                size="sm"
                                onClick={() => openExternalUrl(link.url)}
                                className="relative z-10 cursor-pointer rounded-full"
                            >
                                <DynamicIcon
                                    name={(link.icon || 'link-2') as IconName}
                                    className="h-4 w-4"
                                />
                                {link.text}
                            </Button>
                        ))}
                    </SlidingNav>

                    {/* Mobile nav */}
                    <SlidingNav navId="mobile" activeKey={activeNavKey} className="flex md:hidden">
                        <Button
                            asChild
                            variant="ghost"
                            size="icon"
                            data-active={isNavActive('/') ? 'true' : undefined}
                            className={cn('h-8 w-8', navItemClass(isNavActive('/')))}
                        >
                            <Link to="/">
                                <House className="h-4 w-4" />
                            </Link>
                        </Button>

                        {/* loop thru libraries and create buttons for each library */}
                        {libraries.map((library) => {
                            const active = isNavActive('/library', library.Id);
                            return (
                                <Button
                                    asChild
                                    variant="ghost"
                                    size="sm"
                                    key={library.Id}
                                    data-active={active ? 'true' : undefined}
                                    className={navItemClass(active)}
                                >
                                    <Link to={`/library?library=${library.Id}`}>
                                        <JellyfinLibraryIcon libraryType={library.CollectionType} />
                                    </Link>
                                </Button>
                            );
                        })}

                        <Button
                            asChild
                            variant="ghost"
                            size="icon"
                            data-active={isNavActive('/search') ? 'true' : undefined}
                            className={cn('h-8 w-8', navItemClass(isNavActive('/search')))}
                        >
                            <Link to="/search">
                                <Search className="h-4 w-4" />
                            </Link>
                        </Button>

                        <Button
                            key="random"
                            variant="ghost"
                            size="icon"
                            onClick={handleOpenRandomItem}
                            disabled={isOpeningRandom}
                            className="relative z-10 rounded-full"
                        >
                            <Dices className="h-4 w-4" />
                        </Button>

                        {validLinks.map((link, i) => (
                            <Button
                                key={i}
                                variant="ghost"
                                size="sm"
                                onClick={() => openExternalUrl(link.url)}
                                className="relative z-10 rounded-full"
                            >
                                <DynamicIcon
                                    name={(link.icon || 'link-2') as IconName}
                                    className="h-4 w-4"
                                />
                            </Button>
                        ))}
                    </SlidingNav>
                </div>

                <UserMenu />
            </div>

            <DesktopClock
                className={cn(
                    'pointer-events-auto absolute top-1/2 -translate-y-1/2 hidden md:flex h-11 items-center px-4 rounded-full transition-all duration-300 border text-sm font-medium tabular-nums select-none',
                    isDesktop && isMacOS()
                        ? 'right-23'
                        : isWindowsOrLinux
                          ? 'right-32'
                          : 'right-6 sm:right-12',
                    !overlay || scrolled
                        ? 'border-border bg-background/60 backdrop-blur shadow-sm'
                        : 'border-white/10 bg-background/20 backdrop-blur-md'
                )}
                style={noDragStyle}
            />
        </header>
    );
};

export default TopBar;
