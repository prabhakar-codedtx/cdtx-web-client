import { useContext, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { loadPage, pageKey } from '@/app/pagesSlice';
import { DETAIL_SCREEN } from '@/lib/api/endpoints';
import { DialogRoomContext } from '@/lib/device/dialogContext';
import { useDt } from '@/lib/device/useDt';
import { DetailSkeleton, PageSkeleton } from '@/render/Skeleton';
import { StatusScreen } from '@/render/StatusScreen';
import { PageScreen } from '@/screens/PageScreen';
import { defaultShown, useShowNav } from '@/screens/navVisibility';

/** A screen by its slug (and the title it is opened for, on a detail screen). */
function Screen({ slug, contentId, type }: { slug: string | undefined; contentId?: string; type?: string }) {
  const dispatch = useAppDispatch();
  const dt = useDt();
  const entry = useAppSelector((s) => (slug ? s.pages.pages[pageKey(slug, contentId, dt)] : undefined));
  const viewerVersion = useAppSelector((s) => s.pages.viewerVersion);
  const navStyle = useAppSelector((s) => s.launch.navStyle);
  // The tab bar on this screen, as the CMS decided (`nav.show`); until the page arrives, a storefront keeps
  // it and a detail page follows the Navigation default. Inside the details dialog the screen behind decides.
  const inDialog = useContext(DialogRoomContext) !== null;
  useShowNav(entry?.data?.nav?.show ?? (contentId ? defaultShown(navStyle, 'detail') : true), !inDialog);

  // Asked for again on every visit (what was published since reaches the next one), and when the
  // viewer's progress was saved (Continue Watching's count may have changed).
  useEffect(() => {
    if (slug) void dispatch(loadPage({ slug, contentId, type }));
  }, [slug, contentId, type, dt, viewerVersion, dispatch]);

  if (!slug) return <StatusScreen title="There is nothing to show yet." inDialog={inDialog} />;
  // Keyed by the device too: a page asked for as another device is another page, so the rows the old one
  // had added below (asked for as the old device) are not kept under the new one.
  if (entry?.data)
    return (
      <PageScreen
        key={`${slug}|${contentId ?? ''}|${dt}`}
        screen={slug}
        page={entry.data}
        contentId={contentId}
        dt={dt}
      />
    );
  if (entry?.status === 'failed') {
    return (
      <StatusScreen
        role="alert"
        inDialog={inDialog}
        title={entry.code === 404 ? "This screen isn't available." : 'This screen could not be loaded.'}
        detail={entry.error}
        action={{ label: 'Back to the start', to: '/' }}
      />
    );
  }
  // The page is on its way: the shapes of a title's page (or of a storefront) take its place.
  return contentId ? (
    <DetailSkeleton dt={dt} inDialog={inDialog} />
  ) : (
    <PageSkeleton dt={dt} inDialog={inDialog} />
  );
}

/** `/` (the default tab) and `/p/:slug`. */
export function TabRoute() {
  const { slug } = useParams<{ slug: string }>();
  const tabs = useAppSelector((s) => s.launch.tabs);
  return <Screen slug={slug ?? (tabs.find((t) => t.isDefault) ?? tabs[0])?.slug} />;
}

/**
 * `/title/:type/:id`: the title's detail screen. The server picks the page for the title's type
 * (`detailURL`) and says which of its rails are `visible` for it; `type` is only for an older server.
 */
export function DetailRoute() {
  const { type, id } = useParams<{ type: string; id: string }>();
  return <DetailScreen type={type} id={id} />;
}

/** The detail screen of one title: a full page (`DetailRoute`) or the inside of a dialog (`DetailDialog`). */
export function DetailScreen({ type, id }: { type: string | undefined; id: string | undefined }) {
  if (!id) {
    return (
      <div>
        <strong>There is no detail page for this title.</strong>
        <Link to="/">Back to the start</Link>
      </div>
    );
  }
  return <Screen slug={DETAIL_SCREEN} contentId={id} type={type} />;
}
