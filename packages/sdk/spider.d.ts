import type {
  Awaitable,
  ResourcePlugin,
  ResourceQuery,
  SearchContext,
} from "./index.js";

export interface Spider {
  search(
    query: ResourceQuery,
    page: number,
    context: SearchContext,
  ): Awaitable<{
    list: { vod_id: string | number; vod_name: string; vod_remarks?: string }[];
    pagecount?: number;
  }>;
  detail(
    ref: string,
    context: SearchContext,
  ): Awaitable<{
    vod_play_from?: string;
    vod_play_url: string;
    season?: number;
  }>;
  play(
    line: string,
    value: string,
    context: SearchContext,
  ): Awaitable<{
    url: string;
    headers?: Record<string, string>;
  }>;
}
export function defineSpider(
  spider: Spider,
): Required<
  Pick<ResourcePlugin, "searchResources" | "listPlayback" | "resolvePlayback">
>;
export function select(
  html: string,
  selector: string,
  attribute?: string,
): string[];
