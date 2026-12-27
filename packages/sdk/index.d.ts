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
  search?(query: SearchQuery, settings: Settings): SearchResult;
  getWork?(ref: WorkRef, options: { summary: boolean }, settings: Settings): Record<string, unknown> | null;
  getPerson?(ref: { id: string; name: string }, settings: Settings): ActorProfile | null;
  getArtwork?(query: HeroImageQuery, settings: Settings): Artwork[];
  getHeroImages?(query: HeroImageQuery, settings: Settings): HeroImage[];
  getRecommendations?(query: HeroImageQuery, settings: Settings): Recommendations | null;
  getRecommendationDetail?(item: FeedItem, settings: Settings): Record<string, unknown> | null;
  getCategories?(settings: Settings): FeedCategory[];
  /** filters 中保留键 `__query` 为二级页面底部搜索框提交的搜索关键词 */
  getFeedItems?(
    id: string,
    page: number,
    settings: Settings,
    filters: Settings,
  ): { items: FeedItem[]; hasMore: boolean };
  getHomeFeedItems?(
    ids: string[],
    settings: Settings,
  ): Record<string, { items: FeedItem[]; hasMore: boolean }>;
  getItemDetail?(item: FeedItem, settings: Settings): Record<string, unknown>;
  getActorDetail?(name: string, settings: Settings): ActorProfile | null;
  getPlayback?(
    item: FeedItem,
    settings: Settings,
  ): { directLines: { title: string; streamURL: string }[] };
  scrape?(
    query: string,
    tv: boolean,
    preferred: string,
    settings: Settings,
  ): Record<string, unknown> | null;
}
type Reply = { status: number; body: string };
declare global {
  const folio: {
    httpGet(url: string, headers: Settings): Reply;
    httpPost(url: string, body: string, headers: Settings): Reply;
    log(message: string): void;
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
export interface ResourceSite {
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
  ): { items: ResourceHit[]; nextCursor?: string };
  parseSubscription?(text: string): ResourceSite[];
  probeSite?(input: string, context: SearchContext): boolean;
  listPlayback?(ref: string, context: SearchContext): ResourceOption[];
  resolvePlayback?(
    id: string,
    context: SearchContext,
  ): { url: string; headers?: Record<string, string> };
  resolveMagnet?(uri: string, context: SearchContext): ResourceOption[];
}
