/**
 * The delivery API's JSON in schema 3 (the server's default since 24 Oct 2026), as the client reads
 * it. Every key is always sent (`null` / `[]` when there is nothing); every length is final, in
 * `page.device.unit` (px on the web); fractions are of the drawn card. The client draws only from
 * this: no design value, size or text lives in the client.
 *
 * Reference: `docs/client-contract/SCHEMA-3-KEYS.md`, `KEYS-EXPLAINED.md` and `RENDERING-GUIDE.md`
 * in the CMS repo. An unknown key is ignored; an unknown enum value falls back to the safest one.
 */

export interface Envelope<T> {
  header: {
    code: number;
    message: string;
    start: number | null;
    rows: number | null;
    count: number | null;
    tracking_id: string;
  };
  data: T[];
}

/** The request context every call carries. */
export interface DeliveryContext {
  reg: string;
  locale: string;
  dt: string;
}

// ---- launch config (not inside the envelope) -------------------------------------------------

export interface LaunchSetting {
  key: string;
  type: 'String' | 'Number' | 'Boolean' | 'Json';
  value: unknown;
}

export interface LaunchConfig {
  config: LaunchSetting[];
  geo: { country: string; group: string; ip: string };
  trackingId: string;
}

// ---- Design System (`GET {designSystemURL}`) -------------------------------------------------

export interface ThemeFont {
  key: string;
  name: string;
  family: string;
  source: string;
  stack: string;
  cssUrl: string | null;
}

export interface Theme {
  version: string;
  product: string;
  device: { dt: string; deviceClass: string; unit: string; unitScale: number };
  fonts: ThemeFont[];
  /** The font of any text whose `fontFamily` is null. */
  defaultFontFamily: string | null;
  /** The Design System's colours: `key` (`primary`, `background`, `text-primary`...) and its `value`. */
  colors?: { key: string; name?: string; group?: string; value: string }[];
}

// ---- navigation ------------------------------------------------------------------------------

export interface NavPage {
  slug: string;
  title: string | null;
  icon: string | null;
  position: number | null;
  isDefault: boolean;
  version: number | null;
  versionLabel: string | null;
  publishedAt: string | null;
  /** The page call, complete (relative to the API host). */
  url: string | null;
  /**
   * From the tab bar (`tabsURL`): the tab's id. Its `url` then opens the storefront the tab opens
   * now, and `slug` is the tab's readable key (`home`, `live-tv`). Absent on an older server's nav.
   */
  tabId?: string;
}

/** How the tab bar looks on this device (`GET {tabsURL}` → `style`; Design System → Navigation). */
export interface NavBarStyle {
  placement: 'top' | 'bottom' | 'left' | 'dropdown';
  itemLayout: 'iconText' | 'iconAbove' | 'icon' | 'text';
  align: 'start' | 'center' | 'spread';
  /** px. */
  iconSize: number | null;
  text: NavBarText | null;
  activeText: NavBarText | null;
  textCase: 'none' | 'upper' | 'lower' | 'capitalize';
  background: { color: string | null; gradient: string | null };
  divider: boolean;
  itemColor: string | null;
  activeColor: string | null;
  activeBackground: string | null;
  indicator: {
    type: 'underline' | 'pill' | 'background' | 'sidebar' | 'none';
    color: string | null;
    thickness: number;
  };
  gap: number;
  /** Around the bar's edge, px: each side (one number from an older server). */
  padding: number | { top: number; right: number; bottom: number; left: number };
  /** The bar's height; a sidebar's width (px), open. */
  size: number;
  logo: boolean;
  /** A sidebar that shows icons only, `collapsedSize` wide, always. */
  collapsed: boolean;
  // ---- a sidebar (`placement: left`); absent on an older server ----
  /**
   * `overlay`: the sidebar is stacked on the storefront. It has no panel, only a see-through shade of
   * its colour (`fade`); the hero's artwork runs under it and everything else starts at
   * `contentInset`; opening, it goes over the storefront, which never moves. `beside`: it takes its
   * room from the page, which starts after it.
   */
  sidebarLayer?: 'overlay' | 'beside';
  /** Where the storefront's content starts from the left edge, px (0 when nothing is stacked). */
  contentInset?: number;
  /** Icons only, `collapsedSize` wide, until the pointer or focus moves into it; then `size` wide, with names. */
  expandOnFocus?: boolean;
  /** The sidebar's width while it shows icons only, px. */
  collapsedSize?: number;
  /** When the screen changes to a tab: on select (`ok`), or once focus has rested on it `selectDelayMs`. */
  selectOn?: 'ok' | 'focus';
  selectDelayMs?: number;
  /** How long opening and closing takes, ms. */
  animationMs?: number;
  /** A stacked sidebar's shade: its colour, its stops open (a share of the screen's width) and closed (px). */
  fade?: NavFade | null;
  /** Whether the bar is drawn on a title's detail page and on a grid, when that page or the rail that
   * opens the grid does not say (Design System -> Navigation -> Where the bar shows). Absent: drawn. */
  showOn?: { detail: boolean; grid: boolean };
  /** A tab's corners, px. */
  itemRadius?: number;
  dividerColor?: string | null;
  dividerWidth?: number;
}

/** A stacked sidebar's shade, drawn from the screen's left edge in the sidebar's colour. */
export interface NavFade {
  color: string;
  open: { atScreen: number; opacity: number }[];
  closed: { atPx: number; opacity: number }[];
}

export interface NavBarText {
  fontFamily: string | null;
  fontSize: number | null;
  fontWeight: number | null;
  letterSpacing: number | null;
}

// ---- titles (`GET rail.source.contentUrl`) ---------------------------------------------------

export interface TitleImage {
  /** `0-2x3`, `0-16x9`…; null = the main picture. */
  aspect: string | null;
  url: string | null;
  fallback: boolean;
}

export type BadgeKey =
  | 'top10'
  | 'new'
  | 'recentlyAdded'
  | 'newEpisode'
  | 'leavingSoon'
  | 'uhd4k'
  | 'hdr'
  | 'dolbyVision'
  | 'dolbyAtmos'
  | 'free'
  | 'premium'
  | 'live'
  | 'exclusive'
  | 'original'
  // About the viewer, set by the server for the profile that asked (exactly one is true).
  | 'inWatchlist'
  | 'notInWatchlist';

/** What the player offers for one title (`GET /v1/content/{id}`): only what the title really has. */
export interface Playback {
  renditions: { id: string; label: string; height: number | null; bitrateKbps: number | null; url: string }[];
  audioTracks: { id: string; language: string; label: string; detail: string | null; url: string | null }[];
  subtitles: { id: string; language: string; label: string; kind: string; url: string | null }[];
  intro: { start: number; end: number } | null;
}

/**
 * What `GET /v1/playback/{id}` answers when the viewer may watch: where the title plays from (DASH and
 * HLS over the same chunks, or a plain file for a title without a stream), and the CMS's own subtitle
 * files. `expiresAt` is null until the CDN signs links; then the client asks again before it.
 */
export interface StreamInfo {
  streams: { dash?: string | null; hls?: string | null; mp4?: string | null };
  expiresAt: string | null;
  resumeAt?: number | null;
  durationSeconds?: number | null;
  subtitles?: {
    id: string;
    language: string;
    label: string;
    kind: string;
    url: string;
    isDefault?: boolean;
  }[];
}

/** Why `GET /v1/playback/{id}` refused: the screen shows the matching message (sign in, subscribe...). */
export type PlaybackBlock =
  'signin' | 'subscribe' | 'rent' | 'rental_expired' | 'region' | 'too_many_screens';

/** One title of a rail. An atom's `bind` and a meta row's `fields` name these keys. */
export interface Title {
  id: string;
  slug: string | null;
  type: string | null;
  title: string | null;
  description: string | null;
  releaseYear: number | null;
  durationSeconds: number | null;
  rating: string | null;
  genres: string[];
  languages: string[];
  videoQuality: string[];
  audioQuality: string[];
  episodeLabel: string | null;
  badges: Record<BadgeKey, boolean>;
  /** The link its Share button sends, finished by the server from the product's `shareUrl` setting; null when it set none. */
  shareUrl?: string | null;
  images: TitleImage[];
  logoUrl: string | null;
  previewVideoUrl: string | null;
  /** What `previewVideoUrl` is on a rail that plays videos: `preview`, `trailer` or `main` (the title). */
  previewKind?: 'preview' | 'trailer' | 'main' | string | null;
  /** How a tap on the playing card video carries into the player; null when no video plays. */
  previewHandoff?: PreviewHandoff | null;
  /** The title's trailer: what a Trailer button plays (null or absent: it has none). */
  trailerUrl?: string | null;
  availableUntil: string | null;
  entitlements: unknown;
  /** Only on a title asked for by id (`GET /v1/content/{id}`), not on a rail's titles. */
  playback?: Playback;
  /** The viewer's progress (a Continue Watching title, or one asked for by id): 0-1, "12m left", and
   * where Play resumes. Null otherwise; absent on an older server. */
  watchProgress?: number | null;
  timeLeftLabel?: string | null;
  resumeSeconds?: number | null;
  /** Only on a title asked for by id: whether an episode follows this one (the next in its season,
   * else the first of the next season), and which. Absent on an older server. */
  hasNextEpisode?: boolean;
  nextEpisode?: NextEpisode | null;
  [key: string]: unknown;
}

/** The episode the player goes on to (`Title.nextEpisode`). */
export interface NextEpisode {
  id: string;
  title: string | null;
  episodeLabel: string | null;
}

// ---- shared shapes ---------------------------------------------------------------------------

export interface Point {
  x: number | null;
  y: number | null;
}

export interface Sides {
  top: number | null;
  right: number | null;
  bottom: number | null;
  left: number | null;
}

export interface GradientStop {
  color: string | null;
  opacity: number | null;
  at: number | null;
}

/** CSS degrees: 0 bottom to top, 90 left to right, 180 top to bottom. */
export interface Gradient {
  angle: number | null;
  stops: GradientStop[];
}

/** A picture: `fixed` draws `url`; `content` the title's picture (`field`, else by `card.imageAspect`). */
export interface Image {
  source: 'fixed' | 'content' | string | null;
  url: string | null;
  field: string | null;
  fit: 'cover' | 'contain' | 'fill' | 'width' | 'height' | string | null;
  alignX: 'left' | 'center' | 'right' | string | null;
  alignY: 'top' | 'center' | 'bottom' | string | null;
}

/** What is painted behind something. `type` says which key is in use. */
export interface Fill {
  type: 'color' | 'gradient' | 'image' | string | null;
  color: string | null;
  gradient: Gradient | null;
  image: Image | null;
  /** 0-1 of black over an image. */
  scrim: number | null;
  /** Shown while an image loads, or when it cannot. */
  fallbackColor: string | null;
}

/** `sides` [] = all four. */
export interface Stroke {
  width: number | null;
  color: string | null;
  sides: string[];
}

export interface Shadow {
  type: 'drop' | 'inner' | string | null;
  x: number | null;
  y: number | null;
  blur: number | null;
  spread: number | null;
  color: string | null;
}

/** `lineHeight` is a multiple of `fontSize`; `fontFamily` null = the Design System's default. */
export interface TextStyle {
  fontFamily: string | null;
  fontSize: number | null;
  fontWeight: number | null;
  lineHeight: number | null;
  letterSpacing: number | null;
  color: string | null;
  align: 'left' | 'center' | 'right' | string | null;
  textCase: 'none' | 'uppercase' | 'lowercase' | 'capitalize' | string | null;
  maxLines: number | null;
  shadows: Shadow[];
  /** Cut at `maxLines` and, when the text really is cut, show `moreLabel` to open it (`lessLabel` to cut it again). */
  expandable?: boolean | null;
  moreLabel?: string | null;
  lessLabel?: string | null;
}

// ---- a block: one card design ----------------------------------------------------------------

/** Fractions (0-1) of the drawn card: the `pivot` point of the box sits on (`cx`, `cy`). */
export interface Frame {
  cx: number | null;
  cy: number | null;
  pivot: Point;
  sizing: 'fixed' | 'min' | 'hug' | 'fill' | string | null;
  w: number | null;
  h: number | null;
  /** Hug only: the widest it may be, as a share of the card's width. */
  maxW: number | null;
  pinned: string[];
}

export interface IconFiles {
  /** `as-is`: the file is already painted; `tint`: paint it the layer's `color`. */
  draw: 'as-is' | 'tint' | string | null;
  svg: string | null;
  vectorDrawable: string | null;
  png: { density: string; url: string }[];
}

export interface Slider {
  /** 0-1 (a value above 1 is a percent: known data issue). */
  value: number | null;
  trackColor: string | null;
  progressColor: string | null;
  height: number | null;
  minWidth: number | null;
  cornerRadius: number | null;
  /** Marks the bar draws at the title's ad breaks (`source: adBreaks`); absent when the atom has none. */
  markers?: {
    source: string;
    shape: 'dot' | 'bar' | 'diamond' | string;
    size: number | null;
    color: string | null;
    playedColor: string | null;
  } | null;
}

/** One layer of a box atom, in drawing order. */
export interface Layer {
  type: 'icon' | 'text' | 'slider' | string | null;
  side: 'left' | 'right' | string | null;
  bind: string | null;
  staticText: string | null;
  color: string | null;
  size: number | null;
  emoji: string | null;
  icon: IconFiles | null;
  text: TextStyle | null;
  slider: Slider | null;
  focusColor: string | null;
  focusIcon: IconFiles | null;
}

export interface LayoutStyle {
  direction: 'row' | 'column' | string | null;
  justify: string | null;
  align: 'top' | 'middle' | 'bottom' | string | null;
  gap: number | null;
  padding: Sides;
  width: number | null;
  height: number | null;
  minWidth: number | null;
  minHeight: number | null;
}

export interface BoxStyle {
  background: Fill | null;
  border: Stroke | null;
  cornerRadius: number | null;
  opacity: number;
}

export interface MetaStyle {
  fields: string[];
  separator: string | null;
  listSeparator: string | null;
  gap: number | null;
  fieldColors: Record<string, string>;
  fieldModes: Record<string, 'list' | 'count' | 'first' | 'more' | string>;
  fieldDisplays: Record<string, 'text' | 'badge' | 'tag' | string>;
  /** The colour of the words inside a `badge` or `tag` (`fieldColors` is its fill). Absent when none is set. */
  fieldTextColors?: Record<string, string>;
}

export interface ImageStyle extends Image {
  aspectRatio: number | null;
  fillWidth: boolean;
  /** Of the card's width, on the `roundedCorners` listed. */
  cornerRadiusFrac: number | null;
  roundedCorners: string[];
  opacity: number;
  border: Stroke | null;
}

export interface Style {
  layout: LayoutStyle;
  box: BoxStyle;
  text: TextStyle | null;
  meta: MetaStyle | null;
  image: ImageStyle | null;
  layers: Layer[];
}

/** TV: the look of an atom (a button) when the remote's focus is on it. */
export interface AtomFocus {
  scale: number | null;
  background: Fill | null;
  /** Its icons and text. */
  color: string | null;
  border: Stroke | null;
}

export interface Atom {
  id: string;
  type: 'box' | 'text' | 'meta' | 'image' | string;
  atomId: string | null;
  builtIn: string | null;
  slot: 'overlay' | 'image' | 'below' | 'flow' | string | null;
  zIndex: number | null;
  /** Null inside a component: its auto layout places it. */
  frame: Frame | null;
  /** Already applied to every length in `style`. */
  scale: number | null;
  action: string | null;
  bind: string | null;
  staticText: string | null;
  /** A badge key: drawn only when the title's `badges[key]` is true. */
  showWhen: BadgeKey | string | null;
  /** `hover`: drawn only while the pointer is over the card (or a key's focus is inside it), e.g. a "×"
   * that takes the title out of My list. A touch screen, with no hover, always draws it. Absent or null: always. */
  showOn?: 'hover' | string | null;
  style: Style;
  relative: { fontSize: number | null; cornerRadius: number | null } | null;
  focus: AtomFocus | null;
  role: string | null;
  showLogoWhenAvailable: boolean;
  titleSlot: number | null;
  /** A Video atom (`type: 'video'`): the title's `previewVideoUrl` plays in its frame, over its picture
   * (`style.image`, the poster), as this says. */
  video?: VideoPlayback | null;
  /** While the card's video plays: `fade` (fades out), `hide` (gone at once), `shrink` (to 75%, from its
   * top-left corner); absent: stays. Back as it was when the video ends or stops. */
  whilePlaying?: WhilePlaying | null;
}

export interface LayoutItem {
  type: 'element' | 'group' | string | null;
  id: string | null;
  direction: 'horizontal' | 'vertical' | string | null;
  gap: number | null;
  /** A group of facts in a row: drawn between the ones that show, with `gap` on each side. */
  separator?: string | null;
  items: LayoutItem[];
}

export interface AutoLayout {
  direction: 'horizontal' | 'vertical' | string | null;
  mainAxis: string | null;
  crossAxis: string | null;
  gap: number | null;
  rowGap: number | null;
  wrap: boolean;
  padding: Sides;
  width: { mode: 'hug' | 'fill' | 'fixed' | string | null; value: number | null };
  height: { mode: 'hug' | 'fill' | 'fixed' | string | null; value: number | null };
  items: LayoutItem[];
}

export interface Rule {
  id: string | null;
  item: string | null;
  attr: string | null;
  relation: string | null;
  target: string | null;
  targetAttr: string | null;
  multiplier: number | null;
  constant: number | null;
}

/** A group of atoms laid out as a row or column (`badge-group`: a corner's badge stack). */
export interface Component {
  id: string;
  type: string | null;
  sourceComponentId: string | null;
  slot: 'card' | 'beside' | 'below' | string | null;
  corner: string | null;
  zIndex: number | null;
  frame: Frame | null;
  atoms: Atom[];
  autoLayout: AutoLayout;
  layoutRules: Rule[];
  /** The whole component, while the card's video plays (as an atom's `whilePlaying`). */
  whilePlaying?: WhilePlaying | null;
}

export type WhilePlaying = 'fade' | 'hide' | 'shrink' | string;

/**
 * A card's video layer: which video (`preview` = the title's `previewVideoUrl`), where (`card`, or the
 * inner image's box `inset`, or a box of its own `box`; `left` / `top` / `width` / `height` in designed px
 * from the card's top-left), always under the shade,
 * what starts it, the seconds the picture shows first, the fade over the picture (ms), its end, whether it
 * starts muted, and where it sits among the card's layers (`zIndex`, on `stack`'s scale).
 */
/**
 * How a card's video plays, wherever it sits (the card's video layer, or a Video atom): what starts it,
 * the seconds the picture shows first, the fade, what happens at its end, whether it starts muted, what a
 * tap on it does (`onTap`) and whether the card's Play button carries on from it.
 */
export interface VideoPlayback {
  trigger: 'onScreen' | 'onFocus' | 'onHover' | string;
  delaySec: number;
  fadeMs: number;
  end: 'loop' | 'showThumbnail' | 'stop' | 'next' | string;
  startMuted: boolean;
  /** `openPlayer`: the player, carrying on from the video's second (see `Title.previewHandoff`);
   * `openPlayerFromStart`; `openDetail`: the title's page; `none`: the tap is the card's own. */
  onTap?: 'openPlayer' | 'openPlayerFromStart' | 'openDetail' | 'none' | string;
  playButtonContinues?: boolean;
  /** How far each edge of the box fades into what is behind it, a share of the box (0–0.5); null: sharp. */
  edgeFade?: { left: number; right: number; top: number; bottom: number } | null;
  /** Opening the title's page or the player from the playing video, it goes on playing there at the same
   * second (`carry.ts`). False: the next screen starts its own. Absent (an older server): on. */
  carryOn?: boolean;
  /** A hero carousel waits while the video plays. Absent (older server): on. */
  holdCarousel?: boolean;
  /** Into the player from the playing video: the pre-roll `skip`ped (the video carries on) or `play`ed first. */
  carryPreroll?: 'skip' | 'play' | string;
  /** The player's sound when it opens from the card: `keep` the card video's, or `on`. */
  playerSound?: 'keep' | 'on' | string;
  /** The app's own Sound button for a card without one: its corner, or `none`. */
  soundButton?: 'bottomRight' | 'bottomLeft' | 'topRight' | 'topLeft' | 'none' | string;
  /** "While playing: Shrinks" shrinks an item to this share of its size; items change over `whilePlayingMs`. */
  whilePlayingScale?: number;
  whilePlayingMs?: number;
}

/** Carrying the card's playing video into the player: what the player opens (`main`: the title,
 * `trailer`: its trailer, the card's own address) and where the card's video sits on that timeline —
 * the player starts at `offsetSec` + the card video's second. Null `offsetSec`: from the beginning. */
export interface PreviewHandoff {
  target: 'main' | 'trailer' | string;
  offsetSec: number | null;
}

export interface CardVideo {
  source: 'preview' | string;
  area: 'card' | 'inset' | string;
  left: number | null;
  top: number | null;
  width: number | null;
  height: number | null;
  shapePolygon: Point[];
  trigger: 'onScreen' | 'onFocus' | 'onHover' | string;
  delaySec: number;
  fadeMs: number;
  end: 'loop' | 'showThumbnail' | 'stop' | 'next' | string;
  startMuted: boolean;
  zIndex: number;
  onTap?: VideoPlayback['onTap'];
  playButtonContinues?: boolean;
  edgeFade?: VideoPlayback['edgeFade'];
  carryOn?: boolean;
  holdCarousel?: boolean;
  carryPreroll?: VideoPlayback['carryPreroll'];
  playerSound?: VideoPlayback['playerSound'];
  soundButton?: VideoPlayback['soundButton'];
  whilePlayingScale?: number;
  whilePlayingMs?: number;
}

export interface Card {
  /** The designed size: what `contentFit` and a `designed` rail draw at. */
  width: number | null;
  height: number | null;
  shape: 'rectangle' | 'ribbon' | string | null;
  /** The outline as fractions of the card; [] = a rectangle. */
  shapePolygon: Point[];
  display: 'card' | 'hero' | 'strip' | string | null;
  /** A hero: `width: screen`, `height: screen | ratio`. A strip: `width: lane`, `height: hug`. */
  stretch: { width: string | null; height: string | null } | null;
  /** A strip (a rail's header or footer that is not a card): how its parts are laid out. */
  strip?: {
    direction?: 'row' | 'column' | string | null;
    gap?: number | null;
    align?: string | null;
    distribute?: string | null;
    paddingX?: number | null;
    paddingY?: number | null;
  } | null;
  /** Which of a title's `images[]` the card shows. */
  imageAspect: string | null;
  background: Fill | null;
  insetImage:
    | (Image & {
        left: number | null;
        top: number | null;
        width: number | null;
        height: number | null;
        shapePolygon: Point[];
        /** The picture's own corner radii in design px; absent: square. */
        cornerRadius?: {
          topLeft: number | null;
          topRight: number | null;
          bottomRight: number | null;
          bottomLeft: number | null;
        } | null;
      })
    | null;
  /** The video layer (CMS: Component builder → Video); null: the card has none. */
  video?: CardVideo | null;
  /** Drawn over the picture, in order. */
  shade: Gradient[];
  border: Stroke | null;
  cornerRadiusFrac: {
    topLeft: number | null;
    topRight: number | null;
    bottomRight: number | null;
    bottomLeft: number | null;
  };
  shadows: Shadow[];
  focus: {
    scale: number | null;
    border: Stroke | null;
    glow: { blur: number | null; color: string | null; opacity: number | null } | null;
    durationMs: number | null;
  } | null;
  contentFit: { minScale: number | null; maxScale: number | null };
  stack: { layer: string; zIndex: number }[];
}

/** One card design, sent once per page and named by the rails (`blockKey`). */
export interface Block {
  id: string | null;
  card: Card;
  atoms: Atom[];
  components: Component[];
  layoutRules: Rule[];
  /** Top 10 only: the rank numeral. */
  rank: {
    style: string | null;
    color: string | null;
    gradient: Gradient | null;
    layer: string | null;
  } | null;
}

// ---- rails and page --------------------------------------------------------------------------

export interface TapAction {
  /** `page`: a storefront, its address in `target`. `collection`: the rail's titles in a grid. */
  type: 'detail' | 'player' | 'collection' | 'page' | 'link' | 'none' | string | null;
  target: string | null;
  /** On a `detail` tap: how the details open on this device, already worked out by the server. `dialog` is an overlay; null or `fullScreen` is the page. */
  presentation?: 'fullScreen' | 'dialog' | string | null;
}

export interface RailLayout {
  mode: 'count' | 'designed' | 'exact' | 'tier' | string | null;
  itemsPerView: number | null;
  /** Set only when the rail resizes the card; null = the block's own size. */
  cardWidth: number | null;
  cardHeight: number | null;
  /** Width / height: `count` and `banner` work the height out from it. */
  cardAspectRatio: number | null;
  gap: number | null;
  rowGap: number | null;
  /** Space between the rail's title (or header design) and its cards. */
  headerGap: number | null;
  start: number | null;
  end: number | null;
  /** A rail drawn up beside the hero by this many px. Its start gutter, gaps and cards are sized for the hero's
   * designed width, so they follow the page's width as the hero does (see `scaledToHero` in `Rail.tsx`). */
  pullUp?: number | null;
  /** The share (0 to 1) of the hero's height that `pullUp` follows: with the hero as tall as the window, the pull
   * is `pullUp` at the hero's designed height and changes by this share of any difference from it. */
  pullFollow?: number | null;
  /** TV: free room to keep around the cards for the focus look. */
  focusInset: Point | null;
  direction: 'horizontal' | 'vertical' | string | null;
  bodyPadding: Sides | null;
}

/** One chip of a chip rail (`CMS docs/client-contract/FILTERED-RAILS.md`): its own titles at `contentUrl`. */
export interface RailChip {
  /** `all` is the All chip. */
  key: string;
  /** Already in the viewer's language. */
  label: string;
  /** A picture drawn before the label (an actor's photo, a flag); null: text only. */
  icon: string | null;
  /** Its titles (never more than the rail's limit). */
  count: number | null;
  contentUrl: string;
  /** Only when the chips are drawn as cards (`chips.display: cards`): what tapping this tile opens.
   * `page` a storefront (`target` its address); `collection` its titles (`contentUrl`) in a grid. */
  tap?: TapAction | null;
}

/** How the plain chips of a row look (`chips.style`): all of it is the CMS's, the client only draws it. */
export interface RailChipStyle {
  picture: boolean;
  pictureSize: number;
  pictureShape: 'circle' | 'rounded' | 'square' | string;
  picturePosition: 'left' | 'top' | 'right' | string;
  radius: number;
  paddingX: number;
  paddingY: number;
  /** Between a chip's picture and its label. */
  gap: number;
  /** Between chips. */
  chipsGap: number;
  borderWidth: number;
  fontSize: number;
  fontWeight: number;
  selectedFontWeight: number;
  text: string;
  fill: string;
  border: string;
  selectedText: string;
  selectedFill: string;
  selectedBorder: string;
}

/** A chip rail's row of chips: draw them in this order and select `default` first. */
export interface RailChips {
  /** language | genre | duration | year | actor | category | custom: a hint only. */
  type: string | null;
  default: string;
  /** `chips` (or none sent): a row of chips above the rail's cards. `cards`: the chips are the rail's
   * cards, each a tile drawn with the rail's own card design (its label as the title, its `icon` as the
   * picture), opening its `tap`. */
  display?: 'chips' | 'cards' | string | null;
  /** `chips`: a key of the page's `blocks`: the design each chip is drawn with (its `label` as the title,
   * its `icon` as the picture), at the design's own size. Null or absent: the plain chip. */
  blockKey?: string | null;
  /** `chips` without a `blockKey`: how the plain chip looks. Null or absent: the built-in look (`DEFAULT_CHIP_STYLE`). */
  style?: RailChipStyle | null;
  /** `cards`: the grid rail a tile's titles open in, as `seeAll.collection`. Null: the app's own grid. */
  collection?: Rail | null;
  items: RailChip[];
}

export interface Rail {
  /** This placement on the page. */
  key: string;
  /** Whether the tab bar is drawn on the grid this rail opens (its See all, or a card's collection), as
   * the CMS decided for this device. Absent (an older server): the Navigation default. */
  gridNav?: { show: boolean };
  railId: string | null;
  title: string | null;
  layout: 'hero' | 'carousel' | 'banner' | 'grid' | string | null;
  /** Draw it or not. Every rail is sent; false = not shown for this type of title (a detail page's
   * "Show for" in the CMS) or nothing to show. Absent on an older server: drawn. */
  visible?: boolean;
  autoplay: boolean;
  background: Fill | null;
  titleStyle: TextStyle & { textStyle: string | null; hidden: boolean };
  heroLayout: {
    thumbnailStyle: string | null;
    paging: boolean;
    autoAdvanceSec: number | null;
    thumbnailsShown: number | null;
    thumbnailRatio: string | null;
    thumbnailWidth: number | null;
    /** The paging dots, set in the CMS (lengths in the device's unit; the colours are `#rrggbb[aa]`). */
    dotSize?: number | null;
    /** The current dot's width: a longer pill. */
    dotActiveWidth?: number | null;
    dotGap?: number | null;
    /** Space between the dots and the bottom of the slide. */
    dotBottom?: number | null;
    /** Space at the side when they sit at the left or right. */
    dotInset?: number | null;
    dotColor?: string | null;
    dotActiveColor?: string | null;
    /** Where they sit along the bottom. */
    dotPosition?: 'left' | 'center' | 'right' | null;
    /** The banner's look, set in the CMS (lengths in the device's unit): the space either side, the corner
     * radius, a blurred copy of the slide's art behind it, and the previous / next arrows. */
    bannerInset?: number | null;
    bannerRadius?: number | null;
    /** Space above the banner. */
    bannerTop?: number | null;
    /** Space below the banner (room for the backdrop to fade out). */
    bannerBottom?: number | null;
    /** Height of the fade at the bottom of the backdrop, into the page's colour. */
    backdropFade?: number | null;
    backdrop?: 'off' | 'blur' | null;
    backdropBlur?: number | null;
    /** The black over the backdrop, 0 to 100 (%). */
    backdropDim?: number | null;
    arrowStyle?: 'circle' | 'chevron' | null;
    arrowPlacement?: 'inside' | 'outside' | null;
    /** Play the title's `previewVideoUrl`, as the card's video layer (`card.video`) says. */
    previewVideo?: boolean;
  } | null;
  tap: {
    card: TapAction;
    cards: Record<string, TapAction>;
    elements: Record<string, string>;
    /** The grid rail a card's `collection` tap opens the rail's titles in, as `seeAll.collection`.
     * Null (or an older server): the app's own grid. */
    collection?: Rail | null;
  };
  railLayout: RailLayout;
  /** `tap`: where it goes: `collection` (or none sent) the rail's own titles, `link` its `target`, `none` nowhere. */
  seeAll: {
    show: boolean;
    label: string | null;
    tap?: TapAction;
    /** How it is drawn when no header design draws it: a `text` link (label, arrow), a `button`, or just an `arrow`. */
    style?: 'text' | 'button' | 'arrow' | null;
    /** `left` or `right` of the title row. */
    position?: 'left' | 'right' | null;
    /** Adds the rail's title count: "See all (10)". Absent: yes. */
    showCount?: boolean;
    /** A "View all" card after the last card of a rail that scrolls (never a hero or a grid): the size of the
     * rail's own cards, its words in `endCardLabel`, and a tap that does what `tap` says. */
    endCard?: boolean;
    endCardLabel?: string | null;
    /** How See all is shown: `button` (the link in the header) or `card` (the View all card); null: neither. */
    display?: 'button' | 'card' | string | null;
    /** The View all card's own design, `blocks[endCardBlockKey]`, drawn at the size of the row's cards with
     * no title. Null: the plain card with `endCardLabel`. */
    endCardBlockKey?: string | null;
    /** Font, size, weight, case and `color`. */
    text?: TextStyle | null;
    /** The grid the Collection opens (`tap.type` `collection`): a grid rail designed in the CMS. Its look draws this
     * rail's titles: card design (`blockKey`), columns (`railLayout` `itemsPerView`), gaps, padding
     * (`railLayout.bodyPadding`), title style. Its own titles are not used. Null (or an older server): the app's grid. */
    collection?: Rail | null;
  };
  grid: { maxRows: number | null } | null;
  blockKey: string | null;
  headerKey: string | null;
  footerKey: string | null;
  source: {
    type: string | null;
    /** 0: nothing to show; hide the rail without calling. */
    count: number | null;
    contentUrl: string | null;
    pageSize: number | null;
  };
  /** A chip rail (`source.type: filtered`): its chips. Absent on any other rail; then `source` is used. */
  chips?: RailChips | null;
  /** How the rail's cards move when hovered or focused (web). Only `popup` is drawn by this client. */
  motion?: RailMotion | null;
}

export interface Page {
  schemaVersion: number;
  /** Opened as a tab (`tab.url`): the tab, and the storefront it opens now. */
  tabId?: string;
  storefrontId?: string;
  storefrontSlug?: string;
  id: string | null;
  product: string | null;
  slug: string | null;
  title: string | null;
  version: number | null;
  versionLabel: string | null;
  publishedAt: string | null;
  device: { dt: string | null; deviceClass: string | null; unit: string | null; unitScale: number | null };
  /** Always set; behind everything. */
  background: Fill;
  /** `pageBottom`: room below the last rail (the CMS's Spacing panel). Absent on an older server. */
  spacing: { railGap: number | null; railPadding: Sides; pageBottom?: number | null };
  blocks: Record<string, Block>;
  /** In screen order: the hero first (`layout: hero`), then the rows. */
  rails: Rail[];
  /** Counts rows only (not the hero). More: call again with `start=nextStart`. */
  paging: { start: number | null; rows: number | null; total: number | null; nextStart: number | null };
  /** The page a rail's "See all" opens. Absent on an older server: the client's own default is used. */
  seeAllPage?: SeeAllPageDesign;
  /** Whether the tab bar is drawn on this page, as the CMS decided for this device (Page Builder ->
   * Sidebar). Hidden: the page takes the whole screen and has a Back button. Absent: drawn. */
  nav?: { show: boolean };
  /** How to load the rails' titles bit by bit on this device (Page → Loading in the CMS). Absent on an
   * older server: each rail loads its titles when it comes near the screen. */
  loading?: PageLoading;
}

/**
 * Page → Loading, for this device. Down the page: the titles of the first `railsFirst` rows (the hero is
 * extra), then `railsNext` more when the viewer comes within `railsNextWithin` rows of the last batch.
 * Along a rail: its `contentUrl` asks for the first window; then `titlesNext` more (`offset`) when the viewer
 * is `titlesNextWithin` cards from the end, up to `titlesMax` (and the call's `header.count`).
 */
export interface PageLoading {
  railsFirst: number | null;
  railsNext: number | null;
  railsNextWithin: number | null;
  titlesFirst: number | null;
  titlesNext: number | null;
  titlesNextWithin: number | null;
  titlesMax: number | null;
}

/** How the "See all" list page is drawn (lengths in the device's unit, already scaled). */
export interface SeeAllPageDesign {
  sidePadding: number;
  topPadding: number;
  bottomPadding: number;
  /** The rail title's font size times this. */
  titleScale: number;
  titleGap: number;
  titleMarginBottom: number;
  /** Titles asked for per call. */
  pageSize: number;
  backButton: {
    shape: 'circle' | 'square' | string;
    size: number;
    iconSize: number;
    background: string | null;
    color: string | null;
  };
  showMore: {
    label: string;
    shape: 'pill' | 'rounded' | string;
    borderWidth: number;
    paddingX: number;
    paddingY: number;
    marginTop: number;
  };
}

/** A card drawn over the page while the pointer rests on one of a rail's cards (web): the title's own card, built
 * from `blocks[blockKey]`. `width` / `height` are design px, drawn times the rail card's scale (drawn card width /
 * the rail's card design width); with no `height` it follows the design's shape. */
export interface RailPopup {
  blockKey: string;
  width: number;
  height?: number | null;
  anchor: 'over' | 'start';
  vertical: 'center' | 'top' | 'grow';
  edgeFlip: boolean;
  /** The look and the leaving, all sent by the CMS (the client decides none of it). */
  shadow?: { y: number; blur: number; color: string } | null;
  radius?: number | null;
  background?: string | null;
  /** The card's picture and the content cross-fade this long; absent: as long as it grows. */
  fadeMs?: number | null;
  contentDelayMs?: number | null;
  /** `instant`: removed at once. `reverse`: plays the opening backwards over `timing.exitDurationMs`. */
  exit?: 'instant' | 'reverse' | string | null;
  /** How long the pointer may be off both the card and the pop-up before it closes. */
  leaveGraceMs?: number | null;
  /** The cross-fade's cubic-bezier points. */
  fadeEasing?: number[] | null;
  /** Stacking order above the page. */
  layer?: number | null;
  /** `true`: radius and shadow are drawn times the card scale, like `width`; else screen px. */
  scaleLook?: boolean | null;
}

/**
 * A card that widens while hovered or focused (`CLIENT-MOTION-GUIDE.md` §6): wider, never taller, by `width` px of the
 * card's design (times the rail's card scale). `push`: the cards after it slide aside; `overlay`: it grows over them.
 * `blockKey` (§6.7, sunnxt.com style): while expanded it is drawn with `blocks[blockKey]` (a wide card with the title's
 * details and buttons) for the same title; unset: the card itself, wider (with its 16:9 picture when `swapImage` is `wide`).
 */
export interface RailMotionExpand {
  mode?: 'push' | 'overlay' | string | null;
  width?: number | null;
  edgeFlip?: boolean | null;
  swapImage?: 'wide' | string | null;
  hideBadges?: boolean | null;
  blockKey?: string | null;
}

export interface RailMotion {
  triggers?: string[];
  dwellMs?: number | null;
  timing?: { durationMs?: number | null; exitDurationMs?: number | null; easing?: number[] | null } | null;
  reducedMotion?: 'none' | 'fade' | 'full' | string | null;
  popup?: RailPopup | null;
  expand?: RailMotionExpand | null;
}
