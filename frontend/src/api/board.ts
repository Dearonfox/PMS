import { apiRequest } from "./client";
export { errorMessage } from "./client";

export type Author = { id: number; display_name: string };
export type Post = {
  id: number; title: string; content: string; author: Author;
  view_count: number; comment_count: number; created_at: string; updated_at: string;
};
export type Comment = { id: number; post_id: number; content: string; author: Author; created_at: string; updated_at: string };
export type PostPage = { items: Post[]; page: number; size: number; total: number; total_pages: number };

export async function boardApi<T>(path: string, options: RequestInit = {}): Promise<T> {
  return apiRequest<T>(path, options);
}

export const dateLabel = (value: string) => new Date(value).toLocaleString("ko-KR");
