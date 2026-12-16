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
export type Settings = Record<string, string>;
export interface Plugin {
  getCategories?(settings: Settings): { id: string; title: string }[];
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
