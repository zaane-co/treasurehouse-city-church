import { describe, expect, it } from "vitest";
import { parseVideo, videoFromSaved } from "@/lib/sermons/video";

const yt = "dQw4w9WgXcQ";
const other = "a_B-c1D2e3F";

/** What a church might paste → [video id, start?]. The roadmap asks for 30 (1.10). YouTube only. */
const links: [string, string, string, number?][] = [
  ["watch", `https://www.youtube.com/watch?v=${yt}`, yt],
  ["watch without www", `https://youtube.com/watch?v=${yt}`, yt],
  ["watch, no https", `youtube.com/watch?v=${yt}`, yt],
  ["watch over http", `http://www.youtube.com/watch?v=${yt}`, yt],
  ["watch with - and _ in the id", `https://www.youtube.com/watch?v=${other}`, other],
  ["watch with v not first", `https://www.youtube.com/watch?feature=youtu.be&v=${yt}`, yt],
  ["phone link", `https://m.youtube.com/watch?v=${yt}&feature=share`, yt],
  ["watch in a playlist", `https://www.youtube.com/watch?v=${yt}&list=PL1234567890&index=3`, yt],
  ["watch with a channel tag", `https://www.youtube.com/watch?v=${yt}&ab_channel=TreasureHouse`, yt],
  ["watch with t=90s", `https://www.youtube.com/watch?v=${yt}&t=90s`, yt, 90],
  ["watch with t=1m30s", `https://www.youtube.com/watch?v=${yt}&t=1m30s`, yt, 90],
  ["watch with t=1h2m3s", `https://www.youtube.com/watch?v=${yt}&t=1h2m3s`, yt, 3723],
  ["share link", `https://youtu.be/${yt}`, yt],
  ["share link with si", `https://youtu.be/${yt}?si=AbCdEfGh12345`, yt],
  ["share link with t=125", `https://youtu.be/${yt}?t=125`, yt, 125],
  ["share link in a playlist", `https://youtu.be/${yt}?list=PL1234567890`, yt],
  ["shorts", `https://www.youtube.com/shorts/${yt}`, yt],
  ["shorts with feature", `https://youtube.com/shorts/${yt}?feature=share`, yt],
  ["shorts on a phone", `https://m.youtube.com/shorts/${yt}`, yt],
  ["live", `https://www.youtube.com/live/${yt}`, yt],
  ["live with si", `https://www.youtube.com/live/${yt}?si=xyz123`, yt],
  ["live with feature", `https://youtube.com/live/${yt}?feature=share`, yt],
  ["embed", `https://www.youtube.com/embed/${yt}`, yt],
  ["embed with start", `https://www.youtube.com/embed/${yt}?start=45`, yt, 45],
  ["privacy embed", `https://www.youtube-nocookie.com/embed/${yt}?start=30`, yt, 30],
  ["embed code", `<iframe width="560" height="315" src="https://www.youtube.com/embed/${yt}?si=abc" title="YouTube video player" frameborder="0" allowfullscreen></iframe>`, yt],
  ["privacy embed code", `<iframe src='https://www.youtube-nocookie.com/embed/${yt}?controls=0&amp;start=12'></iframe>`, yt, 12],
  ["music", `https://music.youtube.com/watch?v=${yt}`, yt],
  ["old /v/ link", `https://www.youtube.com/v/${yt}`, yt],
  ["link inside a sentence", `Sunday service: https://youtu.be/${yt} God bless`, yt],
];

const notVideos = [
  "",
  "hello",
  "https://www.youtube.com/",
  "https://www.youtube.com/@TreasureHouse",
  "https://www.youtube.com/channel/UC1234567890",
  "https://www.youtube.com/playlist?list=PL1234567890",
  "https://www.youtube.com/watch?v=short",
  "https://youtu.be/",
  "https://vimeo.com/76979871",
  "https://player.vimeo.com/video/76979871?h=8272103f6e",
  "https://evil.example/watch?v=dQw4w9WgXcQ",
  "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
  "https://www.facebook.com/watch/?v=123456789",
  "<iframe src=\"https://evil.example/embed/x\"></iframe>",
];

describe("sermon video links (1.10)", () => {
  it(`reads ${links.length} kinds of YouTube link`, () => {
    expect(links.length).toBeGreaterThanOrEqual(30);
  });

  it.each(links)("reads a %s", (_, input, id, start) => {
    const video = parseVideo(input);
    expect(video?.provider).toBe("youtube");
    expect(video?.id).toBe(id);
    expect(video?.startSeconds).toBe(start);
  });

  it.each(notVideos)("finds no video in %j", (input) => {
    expect(parseVideo(input)).toBeNull();
  });

  it("plays from YouTube's privacy-enhanced address", () => {
    const video = parseVideo(`https://youtu.be/${yt}`)!;
    expect(video.embedUrl).toBe(`https://www.youtube-nocookie.com/embed/${yt}`);
    expect(video.watchUrl).toBe(`https://www.youtube.com/watch?v=${yt}`);
    expect(video.thumbnailUrl).toBe(`https://i.ytimg.com/vi/${yt}/hqdefault.jpg`);
  });

  it("keeps a start time in both addresses", () => {
    const video = parseVideo(`https://youtu.be/${yt}?t=125`)!;
    expect(video.embedUrl).toBe(`https://www.youtube-nocookie.com/embed/${yt}?start=125`);
    expect(video.watchUrl).toBe(`https://www.youtube.com/watch?v=${yt}&t=125s`);
  });

  it("builds the same addresses from what was saved", () => {
    expect(videoFromSaved(yt).embedUrl).toBe(parseVideo(`https://youtu.be/${yt}`)!.embedUrl);
  });
});
