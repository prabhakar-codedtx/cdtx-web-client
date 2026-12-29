import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type { Title } from '@/lib/api/types';
import {
  SUGGEST_MIN_LENGTH,
  getRailTabs,
  getSearchResults,
  getSuggestions,
  sendSearchEvent,
  getTrending,
  type RailTab,
  type SearchItem,
  type SearchPerson,
  type SearchResults,
  type Suggestion,
  type TrendingSearch,
} from '@/lib/api/search';
import { getDeliveryContext } from '@/lib/device/deviceContext';
import { addRecent, cleanSearch, readRecent, removeRecent } from '@/lib/search/recent';
import { barRowOf, rowsFor, searchSettingsOf, searchStateOf, useSearchPage } from '@/lib/search/page';
import { SearchBarStrip } from '@/screens/SearchBarStrip';
import { SearchRows } from '@/screens/SearchRows';
import { Img } from '@/render/Img';
import { useShowNav } from '@/screens/navVisibility';
import { useTitleActions } from '@/screens/useTitleActions';

/** How long typing pauses before suggestions are asked for. */
const SUGGEST_DELAY_MS = 250;
const TRENDING_SHOWN = 20;

const TAB_NAMES: Record<string, string> = {
  all: 'All',
  movie: 'Movies',
  series: 'Shows',
  season: 'Seasons',
  episode: 'Episodes',
  person: 'People',
};
const tabName = (type: string) =>
  TAB_NAMES[type] ?? type.charAt(0).toUpperCase() + type.slice(1).replace(/_/g, ' ');

/**
 * The line under a title: an episode names its show and number (many episodes share a name); a
 * season says it is a season of its show (the API's type label calls it "Shows", like the show).
 */
function noteOf(t: Title): string {
  const show = (t as Title & { seriesName?: string | null }).seriesName;
  if (t.type === 'episode' && show) return [show, t.episodeLabel].filter(Boolean).join(' · ');
  if (t.type === 'season') return ['Season', show, t.releaseYear].filter(Boolean).join(' · ');
  return [t.typeLabel ?? t.type, t.releaseYear].filter(Boolean).join(' · ');
}

/** The picture of a title for a tile: its portrait (2x3) if it has one, else the first picture. */
function pictureOf(t: Title, aspect: string): string | null {
  const own =
    t.images.find((i) => i.url && i.aspect === aspect) ?? t.images.find((i) => i.url && !i.fallback);
  return own?.url ?? t.images.find((i) => i.url)?.url ?? null;
}

const CSS = `
.srch { color: #fff; min-height: 100vh; background: #08080c; }
.srch-inner { padding: 20px 36px 64px; }
.srch-head { display: flex; align-items: center; gap: 22px; }
.srch-back { flex: 0 0 auto; display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: 50%;
  background: transparent; color: #fff; cursor: pointer; }
.srch-back:hover, .srch-back:focus-visible { background: #ffffff1f; outline: none; }
.srch-bar { position: relative; flex: 1; min-width: 0; }
.srch-box { display: flex; align-items: center; gap: 12px; background: #000; border: 1px solid #ffffff2e;
  border-radius: 8px; padding: 0 10px 0 16px; height: 48px; color: #ffffffb3; }
.srch-box:focus-within { border-color: #ffffff80; }
.srch-box input::placeholder { color: #ffffff8c; }
/* The browser's own clear (x) for type="search" (Chrome, Safari, Edge): we draw our own. */
.srch-box input::-webkit-search-cancel-button, .srch-box input::-webkit-search-decoration { -webkit-appearance: none; appearance: none; }
.srch-bar input[type="search"]::-webkit-search-cancel-button, .srch-bar input[type="search"]::-webkit-search-decoration { -webkit-appearance: none; appearance: none; }
.srch-mic[aria-pressed="true"] { color: #fff; background: #e11d48; animation: srch-pulse 1.2s ease-in-out infinite; }
@keyframes srch-pulse { 0%, 100% { box-shadow: 0 0 0 0 #e11d4880; } 50% { box-shadow: 0 0 0 8px #e11d4800; } }
.srch-box.listening { border-color: #e11d48; }
.srch-voice-note { margin: 10px 0 0 62px; font-size: 14px; color: #fda4af; }
.srch-box input { flex: 1; min-width: 0; background: transparent; border: 0; outline: 0; color: inherit; font: inherit; font-size: 16px; }
.srch-icon-btn { display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: 50%;
  background: transparent; color: #ffffffb3; cursor: pointer; }
.srch-icon-btn:hover, .srch-icon-btn:focus-visible { background: #ffffff1f; color: #fff; outline: none; }
.srch-suggest { position: absolute; left: 0; right: 0; top: 54px; z-index: 4; background: #16161d; border: 1px solid #ffffff1f;
  border-radius: 14px; padding: 6px; box-shadow: 0 12px 32px #0009; }
.srch-row { display: flex; align-items: center; gap: 12px; width: 100%; padding: 8px 10px; border: 0; border-radius: 10px;
  background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.srch-row:hover, .srch-row:focus-visible, .srch-row[aria-selected="true"] { background: #ffffff14; outline: none; }
.srch-thumb { flex: 0 0 auto; width: 40px; height: 56px; border-radius: 6px; overflow: hidden; background: #ffffff14; }
.srch-thumb.round { width: 44px; height: 44px; border-radius: 50%; }
.srch-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.srch-row-main { flex: 1; min-width: 0; }
.srch-row-title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.srch-row-note { font-size: 12px; color: #ffffff8c; }
.srch-h { font-size: 18px; font-weight: 400; color: #ffffffa6; margin: 36px 0 14px; display: flex; align-items: center; justify-content: space-between; }
.srch-link { border: 0; background: transparent; color: #ffffffb3; font: inherit; font-size: 13px; cursor: pointer; }
.srch-link:hover, .srch-link:focus-visible { color: #fff; text-decoration: underline; outline: none; }
.srch-pills { display: flex; gap: 10px; overflow-x: auto; scrollbar-width: none; padding: 2px 0; }
.srch-pills::-webkit-scrollbar { display: none; }
.srch-pill { flex: 0 0 auto; display: inline-flex; align-items: center; gap: 10px; height: 40px; padding: 0 14px; border-radius: 6px;
  border: 1px solid #ffffff4d; background: transparent; color: #fff; font: inherit; font-size: 14px; font-weight: 700; cursor: pointer; }
.srch-pill svg { color: #ffffffcc; }
.srch-pill:hover, .srch-pill:focus-visible { background: #ffffff1a; border-color: #fff; outline: none; }
.srch-posters { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 14px; }
.srch-posters > * { min-width: 0; }
.srch-poster { display: block; width: 100%; padding: 0; border: 1px solid #ffffff26; border-radius: 6px; overflow: hidden;
  aspect-ratio: 2 / 3; background: #ffffff14; cursor: pointer; transition: transform .15s ease; }
.srch-poster img { width: 100%; height: 100%; object-fit: cover; display: block; }
.srch-poster:hover, .srch-poster:focus-visible { transform: scale(1.03); border-color: #fff; outline: none; }
.srch-poster-name { display: grid; place-items: end start; height: 100%; padding: 10px; color: #fff; font-size: 14px; text-align: left; }
.srch-nothing { padding: 40px 0 8px; color: #ffffffb3; }
.srch-nothing strong { display: block; color: #fff; font-size: 22px; margin-bottom: 6px; }
.srch-recent { display: flex; flex-direction: column; }
.srch-recent-row { display: flex; align-items: center; gap: 4px; border-radius: 10px; }
.srch-recent-row:hover { background: #ffffff0d; }
.srch-tabs { display: flex; gap: 8px; overflow-x: auto; margin: 24px 0 18px; padding-bottom: 4px; }
.srch-tab { flex: 0 0 auto; height: 34px; padding: 0 16px; border-radius: 999px; border: 1px solid #ffffff26; background: transparent;
  color: inherit; font: inherit; font-size: 14px; cursor: pointer; }
.srch-tab[aria-selected="true"] { background: #fff; color: #000; border-color: #fff; }
.srch-tab span { opacity: .6; margin-left: 6px; font-size: 12px; }
.srch-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 20px 14px; }
.srch-grid > * { min-width: 0; }
.srch-card { display: block; width: 100%; min-width: 0; border: 0; padding: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.srch-card-pic { width: 100%; aspect-ratio: 2 / 3; border-radius: 10px; overflow: hidden; background: #ffffff14; transition: transform .15s ease; }
.srch-card-pic.round { aspect-ratio: 1; border-radius: 50%; }
.srch-card:hover .srch-card-pic, .srch-card:focus-visible .srch-card-pic { transform: scale(1.04); outline: 2px solid #fff; }
.srch-card:focus-visible { outline: none; }
.srch-card-pic img { width: 100%; height: 100%; object-fit: cover; display: block; }
.srch-card-name { margin-top: 8px; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.srch-card-note { font-size: 12px; color: #ffffff8c; }
.srch-empty { text-align: center; padding: 64px 0; color: #ffffffb3; }
.srch-empty strong { display: block; color: #fff; font-size: 20px; margin-bottom: 8px; }
.srch-more { display: block; margin: 32px auto 0; height: 40px; padding: 0 24px; border-radius: 999px; border: 1px solid #ffffff66;
  background: transparent; color: inherit; font: inherit; cursor: pointer; }
.srch-skel { aspect-ratio: 2 / 3; border-radius: 10px; background: linear-gradient(90deg, #ffffff0d, #ffffff1a, #ffffff0d); background-size: 200% 100%;
  animation: srch-shine 1.2s linear infinite; }
@keyframes srch-shine { to { background-position: -200% 0; } }
@media (prefers-reduced-motion: reduce) { .srch-skel, .srch-mic { animation: none !important; } .srch-card-pic, .srch-poster { transition: none; } }
@media (max-width: 600px) { .srch-inner { padding: 10px 12px 48px; } .srch-head { gap: 8px; }
  .srch-grid, .srch-posters { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px 10px; } }
`;

/** The browser's speech recognition, where it has one (Chrome, Edge, Safari); null elsewhere. */
interface Listener {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult:
    ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

/** What to tell the viewer when listening fails (`error` of the browser's error event). Null: say nothing. */
function voiceProblem(error: string): string | null {
  switch (error) {
    case 'not-allowed':
    case 'service-not-allowed':
      // The browser asks once; after a "Block" it refuses without asking again until the site setting is changed.
      return 'Microphone is blocked for this site. Tap the icon next to the address, turn Microphone on (Allow), then tap the mic again.';
    case 'insecure':
      // Browsers only offer the microphone to https pages (and localhost); elsewhere they refuse without asking.
      return 'Voice search needs a secure (https) connection. Open the site over https, or type your search.';
    case 'audio-capture':
      return 'No microphone was found on this device.';
    case 'no-speech':
      return "Didn't catch that. Tap the mic and try again.";
    case 'network':
      return 'Voice search needs an internet connection.';
    case 'aborted':
      return null;
    default:
      return 'Voice search is not available right now. Type your search instead.';
  }
}
function speechRecognition(): (new () => Listener) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => Listener;
    webkitSpeechRecognition?: new () => Listener;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * `/search?q=&type=`: the app's search, a screen of its own (no tab bar; a back arrow instead).
 * Before typing: trending searches (one row of pills), this device's recent searches (each with an
 * X) and recommended titles. While typing: suggestions. After Enter or a pick: results in tabs, 20 at
 * a time; when nothing is found, trending and recommended titles instead of an empty page. The text
 * and tab live in the address, so Back returns to the last search.
 */
export function SearchScreen() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const type = params.get('type') ?? 'all';
  useShowNav(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { open } = useTitleActions();
  const [listening, setListening] = useState(false);
  // A problem with voice search, shown under the bar until the viewer tries again or types.
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const listener = useRef<Listener | null>(null);
  const [Speech] = useState(speechRecognition);

  const [text, setText] = useState(q);
  const [shownQ, setShownQ] = useState(q);
  // The text the live search wrote to the address itself (so the box is not reset to it) and a nudge to count a search the viewer confirms.
  const liveSynced = useRef('');
  const [countTick, setCountTick] = useState(0);
  const [focused, setFocused] = useState(!q);
  const [trending, setTrending] = useState<TrendingSearch[]>([]);
  const [recent, setRecent] = useState<string[]>(readRecent);
  // Each answer is kept with what it answers, so an answer for an older text or tab is never shown.
  const [suggested, setSuggested] = useState<{ for: string; list: Suggestion[] }>({ for: '', list: [] });
  const [picked, setPicked] = useState<{ for: string; index: number }>({ for: '', index: -1 });
  const [answer, setAnswer] = useState<{
    key: string;
    results: SearchResults | null;
    items: SearchItem[];
    error: string | null;
  }>({
    key: '',
    results: null,
    items: [],
    error: null,
  });
  const [moreBusy, setMoreBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // The address changed (Back, a pick): the box shows that search.
  if (q !== shownQ) {
    setShownQ(q);
    if (q !== liveSynced.current) setText(q);
  }

  useEffect(() => {
    let live = true;
    const ctx = getDeliveryContext();
    getTrending(ctx).then(
      (list) => live && setTrending(list),
      () => live && setTrending([]),
    );
    return () => {
      live = false;
      listener.current?.abort();
    };
  }, []);

  // The CMS's search page, and the search box settings it carries (hint, suggestions while typing).
  const cmsPage = useSearchPage(getDeliveryContext());
  const settings = searchSettingsOf(cmsPage?.page, {
    minLetters: SUGGEST_MIN_LENGTH,
    delayMs: SUGGEST_DELAY_MS,
  });
  const { enabled: asYouType, minLetters, delayMs, liveResults } = settings.asYouType;
  const countsOnOpen = settings.countsOn === 'open';
  const hint = settings.placeholder ?? 'Search for Movies, Shows, Channels etc.';

  // Suggestions for what is being typed, once typing pauses; an older answer is dropped.
  const typed = text.trim();
  const showSuggestions =
    asYouType && focused && typed.length >= minLetters && cleanSearch(typed) !== cleanSearch(q);
  // The last answer stays while the next one loads (the first ask of a text can take a while), so the list does not blink away.
  const suggestions = showSuggestions ? suggested.list : [];
  const active = picked.for === typed ? picked.index : -1;
  const setActive = (next: (i: number) => number) => setPicked({ for: typed, index: next(active) });
  useEffect(() => {
    // With live results the grid is the answer while typing: no separate suggestions ask.
    if (!showSuggestions || liveResults) return;
    const abort = new AbortController();
    const timer = window.setTimeout(() => {
      getSuggestions(typed, getDeliveryContext(), abort.signal).then(
        (list) => setSuggested({ for: typed, list }),
        () => undefined,
      );
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
      abort.abort();
    };
  }, [typed, showSuggestions, liveResults, delayMs]);

  // Results while typing (when the CMS asks for it): the first page of All for the typed text, once typing pauses.
  const [liveAnswer, setLiveAnswer] = useState<{ for: string; results: SearchResults | null }>({
    for: '',
    results: null,
  });
  const liveOn = liveResults && showSuggestions;
  useEffect(() => {
    if (!liveOn) return;
    const abort = new AbortController();
    const timer = window.setTimeout(() => {
      getSearchResults(typed, 'all', 1, getDeliveryContext(), abort.signal).then(
        (r) => setLiveAnswer({ for: typed, results: r }),
        () => undefined,
      );
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
      abort.abort();
    };
  }, [typed, liveOn, delayMs]);
  // The live answer is drawn only while it answers the text in the box.
  const liveReady = liveOn && liveAnswer.for === typed && liveAnswer.results !== null;

  // The results of the search in the address, first page.
  const answerKey = `${q}|${type}`;
  useEffect(() => {
    if (!q) return;
    const abort = new AbortController();
    const key = `${q}|${type}`;
    // The address was written by the live search: its answer is already here, no second ask.
    if (
      liveSynced.current === q &&
      type === 'all' &&
      liveAnswer.results &&
      cleanSearch(liveAnswer.for) === q
    ) {
      setAnswer({ key, results: liveAnswer.results, items: liveAnswer.results.items, error: null });
      return;
    }
    getSearchResults(q, type, 1, getDeliveryContext(), abort.signal).then(
      (r) => setAnswer({ key, results: r, items: r.items, error: null }),
      (e: unknown) => {
        if (abort.signal.aborted) return;
        setAnswer({
          key,
          results: null,
          items: [],
          error: e instanceof Error ? e.message : 'Search failed.',
        });
      },
    );
    return () => abort.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, type]);
  // The tabs the CMS's result tabs row holds (names, order, the ones with results), for the text searched.
  const tabsUrl = cmsPage?.rows.find(
    (r) => r.fills === 'tabs' && r.fillsUrl?.includes('/rail-tabs'),
  )?.fillsUrl;
  const tabsFor = liveReady ? typed : q;
  const [railTabs, setRailTabs] = useState<{ for: string; tabs: RailTab[] }>({ for: '', tabs: [] });
  useEffect(() => {
    if (!tabsUrl || !tabsFor) return;
    const abort = new AbortController();
    getRailTabs(tabsUrl, tabsFor, abort.signal).then(
      (tabs) => setRailTabs({ for: tabsFor, tabs }),
      () => undefined,
    );
    return () => abort.abort();
  }, [tabsUrl, tabsFor]);
  const counted = useRef('');
  const loading = !liveReady && Boolean(q) && answer.key !== answerKey;
  // While another tab loads, the last answer stays (dimmed) instead of flashing empty.
  // A tab tapped on live results: until its own answer comes, the live answer for the same text stays (dimmed), not a blank screen.
  const held =
    !liveReady &&
    Boolean(q) &&
    answer.results === null &&
    !answer.error &&
    liveAnswer.results !== null &&
    cleanSearch(liveAnswer.for) === cleanSearch(q)
      ? liveAnswer.results
      : null;
  const results = liveReady
    ? { ...liveAnswer.results!, hasMore: false }
    : held
      ? { ...held, hasMore: false }
      : q
        ? answer.results
        : null;
  const items = liveReady ? liveAnswer.results!.items : held ? held.items : answer.items;
  // A search is on screen: the one in the address, or the live one for the letters being typed.
  const searching = Boolean(q) || liveReady;
  const failed = !loading && !liveReady ? answer.error : null;

  // Counted for trending when the search runs (once per search; the tab does not matter), unless the CMS counts only after a result is opened.
  const allCount = answer.results?.tabs.find((t) => t.type === 'all')?.count ?? null;
  useEffect(() => {
    // A search the live typing wrote is a draft: it counts once the viewer confirms it (Enter, a pick, a tab).
    if (
      countsOnOpen ||
      !q ||
      loading ||
      allCount === null ||
      counted.current === q ||
      liveSynced.current === q
    )
      return;
    counted.current = q;
    sendSearchEvent(q, allCount, getDeliveryContext());
  }, [countsOnOpen, q, loading, allCount, countTick]);

  // Live results put their search in the address as the viewer types (replacing the entry, so Back is not filled with letters).
  useEffect(() => {
    if (!liveReady) return;
    const clean = cleanSearch(typed);
    if (!clean || (clean === q && type === 'all')) return;
    liveSynced.current = clean;
    setParams({ q: clean }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveReady, typed]);

  const search = (value: string, tab = 'all') => {
    const clean = cleanSearch(value);
    if (!clean) return;
    if (!countsOnOpen) setRecent(addRecent(clean));
    liveSynced.current = '';
    setCountTick((t) => t + 1);
    setFocused(false);
    input.current?.blur();
    setParams(tab === 'all' ? { q: clean } : { q: clean, type: tab }, { replace: true });
  };

  const pick = (s: Suggestion) => {
    if (s.kind === 'query') return search(s.text);
    if (s.kind === 'person') return search(s.name);
    // The title picked, not the letters typed to find it ("octopus", not "oc").
    setRecent(addRecent(s.title ?? typed));
    setFocused(false);
    open(s);
  };

  // With "count after a result is opened": the title opened is saved as the recent search ("jana nayagan", not the "jana" typed to find it);
  // the typed search is what trending counts.
  const opened = (t: Title) => {
    if (countsOnOpen && q) {
      setRecent(addRecent(t.title ?? q));
      sendSearchEvent(q, allCount ?? items.length, getDeliveryContext(), t.id);
    }
    open(t);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const chosen = active >= 0 ? suggestions[active] : undefined;
    if (chosen) pick(chosen);
    else search(text);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showSuggestions || suggestions.length === 0) {
      if (e.key === 'Escape') setFocused(false);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (i + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === 'Escape') {
      setFocused(false);
    }
  };

  const showMore = () => {
    if (!results || moreBusy) return;
    setMoreBusy(true);
    getSearchResults(q, type, results.page + 1, getDeliveryContext()).then(
      (r) => {
        setAnswer((prev) => ({ ...prev, results: r, items: [...prev.items, ...r.items] }));
        setMoreBusy(false);
      },
      () => setMoreBusy(false),
    );
  };

  // A tab taps: in live mode the typed text becomes the search, so the tab sticks.
  const changeTab = (tab: string) =>
    liveReady || (q !== '' && liveSynced.current === q)
      ? search(liveReady ? typed : q, tab)
      : setParams(tab === 'all' ? { q } : { q, type: tab }, { replace: true });

  const shownTrending = useMemo(() => trending.slice(0, TRENDING_SHOWN), [trending]);

  // Back: where the viewer came from; opened at this address (nothing to go back to), the start.
  const back = () => (location.key === 'default' ? navigate('/') : navigate(-1));

  // Voice search: the words appear in the box as they are heard; when the viewer stops speaking,
  // they are searched for, as if typed and Enter pressed. A problem (microphone blocked, nothing
  // heard) is said under the bar instead of the mic just going quiet.
  const listen = () => {
    if (!Speech) return;
    if (listening) {
      listener.current?.stop();
      return;
    }
    // On http (other than localhost) the browser never shows its "Allow microphone?" question: say why at once.
    if (!window.isSecureContext) {
      setVoiceNote(voiceProblem('insecure'));
      return;
    }
    const l = new Speech();
    l.lang = document.documentElement.lang || navigator.language || 'en-IN';
    l.interimResults = true;
    l.maxAlternatives = 1;
    let heard = '';
    let done = false;
    l.onresult = (e) => {
      heard = Array.from(e.results, (r) => r[0]?.transcript ?? '').join('');
      setText(heard);
      const last = e.results[e.results.length - 1];
      if (last?.isFinal && !done) {
        done = true;
        l.stop();
        search(heard);
      }
    };
    l.onerror = (e) => {
      done = true;
      setVoiceNote(voiceProblem(e.error));
    };
    l.onend = () => {
      setListening(false);
      // Some browsers end without a final result: search what was heard so far.
      if (!done && heard.trim()) search(heard);
    };
    listener.current = l;
    setVoiceNote(null);
    setFocused(false);
    setListening(true);
    try {
      l.start();
    } catch {
      setListening(false);
      setVoiceNote(voiceProblem('start'));
    }
  };

  // The CMS's search page (when the product has one): the rows of the state the screen is in replace the
  // built-in Empty and Typing content and sit above the Results / No results content. No page, or no row
  // in this state: the built-in screen draws as it always did.
  // While a search is on its way the state stays Results, so the No results rows never flash.
  const nothingFound = Boolean(results) && results!.tabs.every((t) => t.count === 0);
  const state = searchStateOf(typed, Boolean(q) || liveReady, nothingFound ? 0 : 1);
  // The CMS's search bar (its Search Bar component) is the box when the page has one; it is drawn at
  // the top, not among the rows.
  const cmsBar = cmsPage ? barRowOf(cmsPage.rows) : null;
  // The Typing rows are the suggestions: shown while the box is in use, hidden when the viewer clicks away, back when they return.
  const cmsRows =
    cmsPage && !(state === 'typing' && !focused)
      ? rowsFor(cmsPage.rows, state).filter((r) => r !== cmsBar)
      : [];
  // Result tabs or result cards the CMS designed take the place of the built-in ones.
  // The CMS draws the result types itself: a Result tabs row, or a chip rail of content types.
  const cmsTabs = cmsRows.some(
    (r) =>
      r.fills === 'tabs' ||
      (r.item.level === 'rail' &&
        r.item.rail.chips?.type === 'content_type' &&
        r.item.rail.chips.items.length > 0),
  );
  const cmsResults = cmsRows.some((r) => r.fills === 'results');
  // A Top pick row that has titles for this search is the editor's own answer to it: then the built-in tabs and result cards stay
  // out. Without picks (nothing starts with the text, or no Top pick on the page) the built-in results are drawn as before.
  const picks = new Map((results?.topPicks ?? []).map((p) => [p.key, p.items.length]));
  const designed = cmsRows.some(
    (r) =>
      (r.fills === 'top' || (r.item.level === 'rail' && r.item.rail.source.type === 'search_match')) && (picks.get(r.key) ?? 0) > 0,
  );
  const cmsBlock =
    cmsPage && cmsRows.length > 0 ? (
      <SearchRows
        rows={cmsRows}
        state={state}
        page={cmsPage.page}
        blocks={cmsPage.blocks}
        onSearch={search}
        onTab={changeTab}
        // A result card: a title opens, a person is searched for.
        onOpenResult={(r) => (r.kind === 'person' ? search(r.name) : opened(r))}
        // A tap on a suggested title puts its name in the box and searches it (the title opens from the results).
        onPick={(p) => (p.kind === 'title' ? search(p.title ?? typed) : pick(p))}
        onAction={(action, words, from) => {
          if (action === 'back') back();
          else if (action === 'voice') listen();
          else if (action === 'search') search(from === 'bar' ? text : words);
          else if (action === 'clear') {
            if (from === 'recent') setRecent(removeRecent(words));
            else if (from === 'bar') {
              setText('');
              setFocused(true);
              setParams({}, { replace: true });
              input.current?.focus();
            }
          }
        }}
        data={{
          text,
          query: q,
          trending: shownTrending.map((t) => t.text),
          recent,
          picks: suggestions,
          // The CMS's own tabs when its row names them; else the tabs the search found.
          counts: Object.fromEntries([
            ['all', (results?.tabs ?? []).find((t) => t.type === 'all')?.count ?? 0],
            ...(results?.tabs ?? []).map((t) => [t.type, t.count] as const),
          ]),
          activeType: liveReady ? 'all' : type,
          tabs:
            tabsUrl && railTabs.for === tabsFor
              ? railTabs.tabs.map((t) => ({
                  type: t.type,
                  label: t.label,
                  selected: t.type === (liveReady ? 'all' : type),
                }))
              : (results?.tabs ?? []).map((t) => ({
                  type: t.type,
                  label: tabName(t.type),
                  selected: t.type === type,
                })),
          results: items,
          // What each Top pick row holds: the server chose the titles and left them out of the list.
          topPicks: Object.fromEntries(
            (results?.topPicks ?? []).map((p) => [
              p.key,
              p.items.map((t) => ({ ...t, kind: 'title' as const })),
            ]),
          ),
          similar: Object.fromEntries(
            (results?.similar ?? []).map((p) => [p.key, p.items.map((t) => ({ ...t, kind: 'title' as const }))]),
          ),
          suggestions: suggestions
            .map((s) => (s.kind === 'query' ? s.text : s.kind === 'person' ? s.name : (s.title ?? '')))
            .filter(Boolean),
        }}
      />
    ) : null;

  // The CMS page is still on its way: draw nothing yet, so the built-in screen never flashes before it.
  if (cmsPage === undefined) {
    return (
      <main className="srch" aria-busy="true">
        <style>{CSS}</style>
      </main>
    );
  }

  // The screen is only what the CMS page designs: no published page, or one with no search bar, leaves nothing to draw.
  if (cmsPage === null || !cmsBar) {
    return (
      <main className="srch">
        <style>{CSS}</style>
        <div className="srch-inner">
          <div className="srch-empty" role="alert">
            <strong>Search is not available right now</strong>
            This product has no published Search screen.
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="srch">
      <style>{CSS}</style>
      <div className="srch-inner">
        <div className="srch-head">
          <form className="srch-bar" role="search" onSubmit={onSubmit}>
            <SearchBarStrip
              block={cmsBar.item.block}
              inputRef={input}
              voice={Boolean(Speech)}
              onAction={(action) => {
                if (action === 'back') back();
                else if (action === 'voice') listen();
                else if (action === 'search') search(text);
                else if (action === 'clear') {
                  setText('');
                  setFocused(true);
                  setParams({}, { replace: true });
                  input.current?.focus();
                }
              }}
              inputProps={{
                type: 'search',
                enterKeyHint: 'search',
                autoFocus: !q,
                'aria-label': 'Search',
                placeholder: listening ? 'Listening… speak now' : hint,
                value: text,
                maxLength: 100,
                autoComplete: 'off',
                role: 'combobox',
                'aria-expanded': showSuggestions && suggestions.length > 0,
                'aria-controls': 'srch-suggestions',
                'aria-activedescendant': active >= 0 ? `srch-s-${active}` : undefined,
                onChange: (e) => {
                  setText(e.target.value);
                  setFocused(true);
                  setVoiceNote(null);
                },
                onFocus: () => setFocused(true),
                onBlur: () => window.setTimeout(() => setFocused(false), 150),
                onKeyDown,
              }}
            />
          </form>
        </div>
        {voiceNote && (
          <p className="srch-voice-note" role="alert">
            {voiceNote}
          </p>
        )}

        {searching && !failed && cmsBlock}
        {!searching ? (
          cmsBlock
        ) : failed ? (
          <div className="srch-empty" role="alert">
            <strong>Search is not available right now</strong>
            {failed}
          </div>
        ) : loading && !results ? (
          <div className="srch-grid" style={{ marginTop: 74 }} aria-busy="true">
            {Array.from({ length: 12 }, (_, i) => (
              <div key={i} className="srch-skel" />
            ))}
          </div>
        ) : results && !(nothingFound && cmsBlock) ? (
          // No results with rows set up in the CMS for it: those rows are the whole screen (the built-in
          // message and suggestions are for a product that has none).
          <Results
            results={results}
            items={items}
            type={type}
            loading={loading}
            moreBusy={moreBusy}
            onTab={changeTab}
            onSearch={search}
            onOpen={(t) => opened(t)}
            onMore={showMore}
            hideTabs={cmsTabs || designed}
            hideGrid={cmsResults || designed}
          />
        ) : null}
      </div>
    </main>
  );
}

function Results({
  results,
  items,
  type,
  loading,
  moreBusy,
  onTab,
  onSearch,
  onOpen,
  onMore,
  hideTabs,
  hideGrid,
}: {
  results: SearchResults;
  items: SearchItem[];
  type: string;
  loading: boolean;
  moreBusy: boolean;
  onTab: (type: string) => void;
  onSearch: (text: string) => void;
  onOpen: (t: Title) => void;
  onMore: () => void;
  /** The CMS draws the result tabs / the result cards: the built-in ones stay out. */
  hideTabs?: boolean;
  hideGrid?: boolean;
}) {
  const nothing = results.tabs.every((t) => t.count === 0);
  const pickedAny = (results.topPicks ?? []).some((p) => p.items.length > 0);
  if (nothing)
    return (
      <>
        <div className="srch-nothing" role="status">
          <strong>No results found for “{results.query}”</strong>
          Check the spelling, or try another title, actor or year.
          {results.didYouMean && (
            <div style={{ marginTop: 14 }}>
              Did you mean{' '}
              <button
                type="button"
                className="srch-link"
                style={{ fontSize: 15, color: '#fff', textDecoration: 'underline' }}
                onClick={() => onSearch(results.didYouMean!)}
              >
                {results.didYouMean}
              </button>
              ?
            </div>
          )}
        </div>
      </>
    );
  return (
    <>
      {!hideTabs && (
        <div className="srch-tabs" role="tablist" aria-label="Result types">
          {results.tabs.map((t) => (
            <button
              key={t.type}
              type="button"
              role="tab"
              className="srch-tab"
              aria-selected={t.type === type}
              onClick={() => onTab(t.type)}
            >
              {tabName(t.type)}
              <span>{t.count}</span>
            </button>
          ))}
        </div>
      )}
      {results.didYouMean && (
        <p style={{ margin: '0 0 16px', color: '#ffffffb3' }}>
          Did you mean{' '}
          <button
            type="button"
            className="srch-link"
            style={{ fontSize: 15, color: '#fff', textDecoration: 'underline' }}
            onClick={() => onSearch(results.didYouMean!)}
          >
            {results.didYouMean}
          </button>
          ?
        </p>
      )}
      {!hideGrid && (
        <div className="srch-grid" role="list" style={{ opacity: loading ? 0.5 : 1 }}>
          {items.map((item) => (
            <div key={`${item.kind}-${item.id}`} role="listitem">
              {item.kind === 'person' ? (
                <PersonCard p={item} onSearch={onSearch} />
              ) : (
                <TitleCard t={item} onOpen={onOpen} />
              )}
            </div>
          ))}
        </div>
      )}
      {/* A Top pick holds the titles found (the server took them out of the list): the list being empty is not "nothing". */}
      {!hideGrid && items.length === 0 && !loading && !pickedAny && (
        <div className="srch-empty">Nothing in this tab.</div>
      )}
      {results.hasMore && (
        <button type="button" className="srch-more" disabled={moreBusy} onClick={onMore}>
          {moreBusy ? 'Loading…' : 'Show more'}
        </button>
      )}
    </>
  );
}

function TitleCard({ t, onOpen }: { t: Title; onOpen: (t: Title) => void }) {
  const pic = pictureOf(t, '0-2x3');
  const note = noteOf(t);
  return (
    <button type="button" className="srch-card" onClick={() => onOpen(t)} aria-label={t.title ?? 'Title'}>
      <div className="srch-card-pic">{pic && <Img src={pic} alt="" />}</div>
      <div className="srch-card-name">{t.title}</div>
      {note && <div className="srch-card-note">{note}</div>}
    </button>
  );
}

function PersonCard({ p, onSearch }: { p: SearchPerson; onSearch: (text: string) => void }) {
  return (
    <button
      type="button"
      className="srch-card"
      onClick={() => onSearch(p.name)}
      aria-label={`Titles with ${p.name}`}
    >
      <div className="srch-card-pic round">{p.photoUrl && <Img src={p.photoUrl} alt="" />}</div>
      <div className="srch-card-name" style={{ textAlign: 'center' }}>
        {p.name}
      </div>
    </button>
  );
}
