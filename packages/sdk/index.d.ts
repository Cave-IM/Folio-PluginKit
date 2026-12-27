export type Awaitable<T> = T | Promise<T>;
export type FeedItem = {
  id: string;
  title: string;
  posterURL?: string;
  mediaCategory?: string;
  [key: string]: unknown;
};
export type ActorProfile = {
  name: string;
  aliases?: string[];
  avatarURL?: string;
  birthday?: string;
  height?: string;
  measurements?: string;
  cup?: string;
  bloodType?: string;
  hometown?: string;
  hobby?: string;
  bio?: string;
  externalPersonID?: string;
  socialLinks?: { label: string; url: string }[];
  galleryURLs?: string[];
  galleryTotalCount?: number;
  worksTotalCount?: number;
  filmography?: Record<string, unknown>[];
  timeFilmography?: Record<string, unknown>[];
  mediaCategory?: string;
  [key: string]: unknown;
};
export type FeedCategory = {
  id: string;
  title: string;
  mediaCategory?: string;
  group?: string;
  supportsFiltering?: boolean;
  filterGroups?: {
    id: string;
    title: string;
    defaultValue?: string;
    options: { id: string; title: string }[];
  }[];
  /** 是否在二级分类/筛选页面底部显示悬浮搜索栏（默认 false） */
  supportsSearch?: boolean;
  /** 可选：自定义底部搜索栏占位文案 */
  searchPlaceholder?: string;
  presentation?: string;
  defaultRows?: number;
  defaultItemsPerRow?: number;
  systemImage?: string;
};
export type Settings = Record<string, string>;
export type HeroImageQuery = {
  title: string;
  year?: string;
  isTV: boolean;
  tmdbID?: number;
  doubanID?: string;
};
export type HeroImage = {
  url: string;
  width: number;
  height: number;
  voteAverage?: number;
  voteCount?: number;
  poster?: boolean;
};
export type Recommendations = {
  similarItems?: FeedItem[];
  relatedItems?: FeedItem[];
};
export type WorkRef = {
  id: string;
  mediaCategory: "movie" | "tv" | "variety" | "av";
  externalIDs?: Record<string, string>;
};
export type SearchQuery = {
  keyword: string;
  page: number;
  limit: number;
  mediaCategory?: WorkRef["mediaCategory"] | "person";
};
export type SearchResult = {
  works: (FeedItem & WorkRef)[];
  people: (ActorProfile & { id: string })[];
  hasMore?: boolean;
};
export type Artwork = HeroImage & {
  kind: "backdrop" | "poster" | "logo";
  thumbnailURL?: string;
  language?: string;
};
export interface Plugin {
  search?(query: SearchQuery, settings: Settings): Awaitable<SearchResult>;
  getWork?(ref: WorkRef, options: { summary: boolean }, settings: Settings): Awaitable<Record<string, unknown> | null>;
  getPerson?(ref: { id: string; name: string }, settings: Settings): Awaitable<ActorProfile | null>;
  getArtwork?(query: HeroImageQuery, settings: Settings): Awaitable<Artwork[]>;
  getHeroImages?(query: HeroImageQuery, settings: Settings): Awaitable<HeroImage[]>;
  getRecommendations?(query: HeroImageQuery, settings: Settings): Awaitable<Recommendations | null>;
  getRecommendationDetail?(item: FeedItem, settings: Settings): Awaitable<Record<string, unknown> | null>;
  getCategories?(settings: Settings): Awaitable<FeedCategory[]>;
  /** filters 中保留键 `__query` 为二级页面底部搜索框提交的搜索关键词 */
  getFeedItems?(
    id: string,
    page: number,
    settings: Settings,
    filters: Settings,
  ): Awaitable<{ items: FeedItem[]; hasMore: boolean }>;
  getHomeFeedItems?(
    ids: string[],
    settings: Settings,
  ): Awaitable<Record<string, { items: FeedItem[]; hasMore: boolean }>>;
  getItemDetail?(item: FeedItem, settings: Settings): Awaitable<Record<string, unknown>>;
  getActorDetail?(name: string, settings: Settings): Awaitable<ActorProfile | null>;
  getPlayback?(
    item: FeedItem,
    settings: Settings,
  ): Awaitable<{ directLines: { title: string; streamURL: string }[] }>;
  scrape?(
    query: string,
    tv: boolean,
    preferred: string,
    settings: Settings,
  ): Awaitable<Record<string, unknown> | null>;
}
type Reply = { status: number; body: string };
export interface HTTPResponse {
  status: number;
  ok: boolean;
  text(): Promise<string>;
  json(): Promise<unknown>;
}
export type Fetch = (url: string, options?: {method?: "GET" | "POST"; body?: string; headers?: Settings}) => Promise<HTTPResponse>;
declare global {
  const folio: {
    httpGet(url: string, headers: Settings): Reply;
    httpPost(url: string, body: string, headers: Settings): Reply;
    log(message: string): void;
    http: {
      fetch: Fetch;
      get(url: string, headers?: Settings): Promise<HTTPResponse>;
      post(url: string, body: string, headers?: Settings): Promise<HTTPResponse>;
    };
    html: { xpath(html: string, expression: string): string[] };
  };
  const Folio: {
    resources: {
      readText(path: string): string;
      readJSON(path: string): unknown;
    };
  };
}

export interface ResourceQuery {
  title: string;
  originalTitle?: string;
  aliases: string[];
  year?: number;
  code?: string;
  externalIDs: Record<string, string>;
  mediaType?: "movie" | "series";
  season?: number;
  episode?: number;
}
export interface FolioSubscription {
  folio?: { schemaVersion: 1; name?: string };
  sites: Array<{
    key: string;
    name?: string;
    type: number;
    api: string;
    searchable?: boolean | 0 | 1;
    ext?: unknown;
  }>;
}

export interface ResourceSite {
  /** Output of the signed parser, never a permission grant. */
  endpoint?: string;
  searchable?: boolean;
  extJSON?: string;
  subscriptionName?: string;
  equivalentPlugin?: string;
  key: string;
  name: string;
  api: string;
  type: number;
}
export interface SearchContext {
  site?: ResourceSite;
  cursor?: string;
  endpoint?: string;
  token?: string;
}
export type ResourceHit = {
  id: string;
  title: string;
  quality?: string;
  sizeBytes?: number;
  subtitles?: string[];
} & (
  | {
      kind: "share";
      provider: string;
      url: string;
      code?: string;
      fileID?: string;
    }
  | { kind: "magnet"; uri: string; seeders?: number }
  | { kind: "stream"; ref: string; lineID?: string }
);
export interface ResourceOption {
  id: string;
  title: string;
  line: string;
  episode?: number;
  season?: number;
  quality?: string;
}
export interface ResourcePlugin {
  searchResources(
    query: ResourceQuery,
    context: SearchContext,
  ): Awaitable<{ items: ResourceHit[]; nextCursor?: string }>;
  parseSubscription?(text: string): Awaitable<ResourceSite[]>;
  probeSite?(input: string, context: SearchContext): Awaitable<boolean>;
  listPlayback?(ref: string, context: SearchContext): Awaitable<ResourceOption[]>;
  resolvePlayback?(
    id: string,
    context: SearchContext,
  ): Awaitable<{ url: string; headers?: Record<string, string> }>;
  resolveMagnet?(uri: string, context: SearchContext): Awaitable<ResourceOption[]>;
}
