// NOT IMPLEMENTED IN BACKEND — no posts/media service exists (guide §00 §3.6,
// §2.4). This type backs the Posts page's mocked data only; there is no real
// endpoint to integrate it against.
export interface InstagramPost {
  id: string;
  accountId: string;
  thumbnailUrl: string;
  caption: string;
  type: "reel" | "post" | "carousel";
  publishedAt: string;
  status: "draft" | "published";
  automationActive: boolean;
  stats: {
    likes: number;
    comments: number;
    reach: number;
  };
}
