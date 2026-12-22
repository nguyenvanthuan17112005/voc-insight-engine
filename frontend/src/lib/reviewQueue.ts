import type { FeedbackItem } from "@/types/voc";

export interface ReviewQueueQuery {
  q: string;
  priorityOnly: boolean;
  hideSpam: boolean;
  page: number;
  /** One feedback item opened from another screen to correct its labels; empty = the normal queue. */
  record: string;
}

export interface ReviewQueueData {
  /** Size of the whole queue, whatever the search box and the priority switch say. */
  total_matching: number;
  priority_total?: number;
  filtered_total?: number;
  page?: number;
  page_count?: number;
  /** Confident results that people checked anyway, and how many of them were wrong. */
  random_check?: { checked: number; wrong: number };
  items: FeedbackItem[];
}

export const DEFAULT_REVIEW_QUERY: ReviewQueueQuery = { q: "", priorityOnly: false, hideSpam: true, page: 1, record: "" };
