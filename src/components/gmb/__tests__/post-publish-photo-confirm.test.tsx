import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { http, HttpResponse, delay, type JsonBodyType } from "msw";
import { act, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makePost, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { qk } from "@/lib/queryKeys";
import { photoPublishRisk } from "@/lib/gmbPostMedia";
import { usePublishGmbPost } from "@/hooks/gmb/useGmbPosts";
import { PostWorkflowActions } from "@/components/gmb/post-workflow-actions";
import type { GmbPost, GmbPostImageStatus } from "@/types/gmb";

/**
 * Fix B: publishing while the photo is not ready asks first. Production (2026-10-18) had one interactive
 * post published 20 s after creation, before its image was ready: it went to Google text-only and the
 * image job was then skipped (POST_PUBLISHED). Mocks only.
 */
const P = `${GMB_BASE}/gmb/posts/post-1`;
const seen: string[] = [];
const publishes = () => seen.filter((r) => r === "POST /posts/post-1/publish").length;

function renderActions(over: Partial<GmbPost> = {}, cached?: Partial<GmbPost>) {
  const post = makePost({ workflow_status: "APPROVED", post_type: "UPDATE", ...over });
  const utils = renderWithClient(<PostWorkflowActions post={post} editing={false} onEdit={() => {}} />);
  utils.client.setQueryData(qk.gmbPost(post.id), { ...post, ...cached });
  utils.client.setQueryData(qk.gmbPosts("loc-1", 1, 20), { items: [post], meta: { page: 1, page_size: 20, total: 1 } });
  return utils;
}

function servePublish(status = 200, body: JsonBodyType = envelope(makePost({ workflow_status: "PUBLISHED" }))) {
  server.use(
    http.post(`${P}/publish`, async () => {
      await delay(30);
      return HttpResponse.json(body, { status });
    }),
    http.get(P, () => HttpResponse.json(envelope(makePost({ workflow_status: "PUBLISH_FAILED" })))),
  );
}

const publishButton = () => screen.getByRole("button", { name: "Publish to Google" });
const dialogTitle = () => screen.queryByText("Publish without a photo?");

beforeEach(() => {
  seen.length = 0;
  setAuthenticated();
  server.events.on("request:start", ({ request }) => seen.push(`${request.method} ${new URL(request.url).pathname.replace("/api/v1/gmb", "")}`));
});
afterEach(() => server.events.removeAllListeners());

describe("photoPublishRisk", () => {
  it.each([
    ["PENDING", "pending"],
    [null, null],
    ["SUCCEEDED", null],
    ["FAILED", null],
    ["SKIPPED", null],
    ["EXPIRED", null],
    ["GENERATING", "unknown"], // not a status this client knows: never assumed ready
    ["something-new", "unknown"],
  ])("image_status %s -> %s", (status, risk) => {
    expect(photoPublishRisk(makePost({ image_status: status as GmbPostImageStatus | null }))).toBe(risk);
  });
});

describe("Publish while the photo is not ready", () => {
  it("a PENDING photo opens the confirmation and sends nothing", async () => {
    servePublish();
    renderActions({ image_status: "PENDING" });
    await userEvent.click(publishButton());
    expect(await screen.findByText("Publish without a photo?")).toBeInTheDocument();
    expect(screen.getByText(/still being generated/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Wait for photo" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish without photo" })).toBeInTheDocument();
    expect(publishes()).toBe(0);
  });

  it("an unknown photo status also asks first (never assumed ready), with its own wording", async () => {
    servePublish();
    renderActions({ image_status: "GENERATING" as GmbPostImageStatus });
    await userEvent.click(publishButton());
    expect(await screen.findByText(/can't confirm this post's photo is ready/)).toBeInTheDocument();
    expect(publishes()).toBe(0);
  });

  it("'Publish without photo' publishes exactly once and writes the server's post", async () => {
    servePublish();
    const { client } = renderActions({ image_status: "PENDING" });
    await userEvent.click(publishButton());
    await userEvent.click(await screen.findByRole("button", { name: "Publish without photo" }));
    await waitFor(() => expect(client.getQueryData<GmbPost>(qk.gmbPost("post-1"))?.workflow_status).toBe("PUBLISHED"));
    expect(publishes()).toBe(1);
    expect(dialogTitle()).not.toBeInTheDocument();
  });

  it("'Wait for photo' closes the confirmation and sends nothing", async () => {
    servePublish();
    renderActions({ image_status: "PENDING" });
    await userEvent.click(publishButton());
    await userEvent.click(await screen.findByRole("button", { name: "Wait for photo" }));
    await waitFor(() => expect(dialogTitle()).not.toBeInTheDocument());
    expect(publishes()).toBe(0);
    expect(publishButton()).toBeEnabled();
  });

  it("a double click on 'Publish without photo' still sends one request", async () => {
    servePublish();
    renderActions({ image_status: "PENDING" });
    await userEvent.click(publishButton());
    const confirm = await screen.findByRole("button", { name: "Publish without photo" });
    await userEvent.dblClick(confirm);
    await waitFor(() => expect(publishes()).toBe(1));
    await delay(80);
    expect(publishes()).toBe(1);
  });

  it("a failed publish after confirming shows the error and recovers the controls", async () => {
    servePublish(409, errorEnvelope("This post's state changed. Reload it and try again."));
    renderActions({ image_status: "PENDING" });
    await userEvent.click(publishButton());
    await userEvent.click(await screen.findByRole("button", { name: "Publish without photo" }));
    await waitFor(() => expect(seen).toContain("GET /posts/post-1")); // existing resync after a server failure
    expect(publishes()).toBe(1);
    expect(dialogTitle()).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument()); // no lingering "Publishing…"
  });

  it("checks the freshest cached post, not stale props", async () => {
    servePublish();
    // Rendered as ready, but the (polled) cache now says the photo is still generating -> ask.
    renderActions({ image_status: "SUCCEEDED" }, { image_status: "PENDING" });
    await userEvent.click(publishButton());
    expect(await screen.findByText("Publish without a photo?")).toBeInTheDocument();
    expect(publishes()).toBe(0);
  });

  it("a photo that became ready meanwhile publishes without asking", async () => {
    servePublish();
    renderActions({ image_status: "PENDING" }, { image_status: "SUCCEEDED" });
    await userEvent.click(publishButton());
    await waitFor(() => expect(publishes()).toBe(1));
    expect(dialogTitle()).not.toBeInTheDocument();
  });
});

describe("Existing behaviour is unchanged when the photo is settled", () => {
  it.each([["SUCCEEDED"], ["FAILED"], ["SKIPPED"], ["EXPIRED"], [null]] as const)(
    "image_status %s publishes straight away with no confirmation",
    async (status) => {
      servePublish();
      renderActions({ image_status: status as GmbPostImageStatus | null });
      await userEvent.click(publishButton());
      await waitFor(() => expect(publishes()).toBe(1));
      expect(dialogTitle()).not.toBeInTheDocument();
    },
  );

  it("repeated clicks on Publish send one request", async () => {
    servePublish();
    renderActions({ image_status: "SUCCEEDED" });
    await userEvent.dblClick(publishButton());
    await waitFor(() => expect(publishes()).toBe(1));
    await delay(80);
    expect(publishes()).toBe(1);
  });

  it("Retry Publish (PUBLISH_FAILED) follows the same photo rule", async () => {
    servePublish();
    renderActions({ workflow_status: "PUBLISH_FAILED", image_status: "PENDING" });
    await userEvent.click(screen.getByRole("button", { name: "Retry Publish" }));
    expect(await screen.findByText("Publish without a photo?")).toBeInTheDocument();
    expect(publishes()).toBe(0);
  });
});

describe("Series posts share the Publish action", () => {
  const series = { series_id: "s-1", occurrence_id: "o-1", occurrence_date: "2026-10-20" };

  it("a series post with a ready photo publishes exactly as before", async () => {
    servePublish();
    renderActions({ image_status: "SUCCEEDED", series });
    await userEvent.click(publishButton());
    await waitFor(() => expect(publishes()).toBe(1));
    expect(dialogTitle()).not.toBeInTheDocument();
  });

  it("a series post whose photo is still PENDING gets the same confirmation", async () => {
    servePublish();
    renderActions({ image_status: "PENDING", series });
    await userEvent.click(publishButton());
    expect(await screen.findByText("Publish without a photo?")).toBeInTheDocument();
    expect(publishes()).toBe(0);
  });
});

describe("usePublishGmbPost guard (defence in depth)", () => {
  function hook(post: GmbPost) {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    client.setQueryData(qk.gmbPost(post.id), post);
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return renderHook(() => usePublishGmbPost(post.id), { wrapper });
  }

  it("refuses a PENDING-photo publish without the explicit choice, locally (no request)", async () => {
    servePublish();
    const { result } = hook(makePost({ workflow_status: "APPROVED", image_status: "PENDING" }));
    await act(async () => {
      await expect(result.current.mutateAsync()).rejects.toThrow(/photo isn't ready yet/);
    });
    expect(publishes()).toBe(0);
  });

  it("sends the publish when the owner chose to publish without the photo", async () => {
    servePublish();
    const { result } = hook(makePost({ workflow_status: "APPROVED", image_status: "PENDING" }));
    await act(async () => {
      await result.current.mutateAsync({ withoutPhoto: true });
    });
    expect(publishes()).toBe(1);
  });
});
