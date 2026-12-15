import { useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { onSignInRequired } from '@/lib/auth/required';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { boot } from '@/app/launchSlice';
import { clearToast } from '@/app/uiSlice';
import { ShareMenu } from '@/screens/ShareMenu';
import { useDt } from '@/lib/device/useDt';
import { useFonts } from '@/lib/useFonts';
import { TopNav } from '@/screens/TopNav';
import { PageSkeleton } from '@/render/Skeleton';
import { StatusScreen } from '@/render/StatusScreen';

/**
 * The frame every screen sits in: it starts the client (launch config, then the tabs), holds the tab
 * bar, and answers for the launch flags: under maintenance or past a forced update, nothing else shows.
 */
export function Shell() {
  const dispatch = useAppDispatch();
  const dt = useDt();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { status, error, launch, theme } = useAppSelector((s) => s.launch);
  const toast = useAppSelector((s) => s.ui.toast);
  // The sign-in screens need no storefront: they draw even when the server refuses everyone else.
  const onAuthScreen = pathname === '/login' || pathname === '/callback';

  // Start, and ask again for the tabs when the window changes into or out of a phone's width.
  useEffect(() => {
    if (!onAuthScreen) void dispatch(boot());
  }, [dispatch, dt, onAuthScreen]);

  // The server wants a signed-in viewer (a 401 that renewing could not fix): go and sign in, and come back here.
  useEffect(
    () =>
      onSignInRequired((hadSession) => {
        if (onAuthScreen) return;
        const next = encodeURIComponent(pathname + search);
        navigate(`/login?next=${next}${hadSession ? '&expired=1' : ''}`, { replace: true });
      }),
    [navigate, onAuthScreen, pathname, search],
  );

  useFonts(theme);

  // Text whose `fontFamily` is null is drawn in the Design System's default font.
  useEffect(() => {
    document.body.style.fontFamily = theme?.defaultFontFamily ?? '';
  }, [theme]);

  // A new screen starts at the top. (A dialog does not change this `pathname`: inside `AppRoutes` the
  // location is the screen behind it, so opening or closing a dialog leaves that screen where it was.)
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => dispatch(clearToast()), 3200);
    return () => window.clearTimeout(t);
  }, [toast, dispatch]);

  if (onAuthScreen) return <Outlet />;
  if (status === 'failed') {
    return (
      <StatusScreen
        role="alert"
        title="The storefront could not be loaded."
        detail={error}
        action={{ label: 'Try again', onClick: () => void dispatch(boot()) }}
      />
    );
  }
  // Before the app has started there is no tab bar either: the skeleton draws a stand-in.
  if (!launch) return <PageSkeleton dt={dt} bar />;
  if (launch.maintenanceEnabled) {
    return (
      <StatusScreen
        title="We will be back soon."
        detail={launch.maintenanceMessage ?? 'The service is under maintenance.'}
      />
    );
  }
  if (launch.forceUpdate) {
    return (
      <StatusScreen
        title="An update is required."
        detail="Please reload to get the latest version."
        action={{ label: 'Reload', onClick: () => window.location.reload() }}
      />
    );
  }
  return (
    <>
      {pathname !== '/profiles' && <TopNav />}
      {status === 'ready' ? <Outlet /> : <PageSkeleton dt={dt} />}
      {toast && (
        // Fixed to the window: on a long page a message at the end of it would never be seen.
        <div
          role="status"
          style={{
            position: 'fixed',
            left: '50%',
            bottom: 32,
            transform: 'translateX(-50%)',
            zIndex: 1100,
            maxWidth: 'calc(100vw - 32px)',
            padding: '12px 20px',
            borderRadius: 8,
            background: '#1b1b22',
            color: '#ffffff',
            fontSize: 14,
            boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
          }}
        >
          {toast.text}
        </div>
      )}
      <ShareMenu />
    </>
  );
}
