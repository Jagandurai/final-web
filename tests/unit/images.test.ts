import { describe, expect, it } from "vitest";
import { WIDTHS, imgSrcSet, imgUrl, snapWidth, variant } from "@/src/lib/images";
import { thumb } from "@/src/lib/shared";

const url = "https://res.cloudinary.com/demo/image/upload/v123/nonprod/gallery/a.jpg";

describe("image variants", () => {
  it("snaps to the fixed ladder and never exceeds it", () => {
    expect(snapWidth(200)).toBe(240);
    expect(snapWidth(5000)).toBe(2400);
    expect(WIDTHS).toContain(snapWidth(913));
  });
  it("uses limit crop (no upscaling), auto format and quality, with no enhancement", () => {
    const out = imgUrl(url, 640);
    expect(out).toContain("c_limit,w_640,q_auto,f_auto");
    expect(out).not.toMatch(/e_(improve|sharpen|enhance)|e_auto/);
    expect(thumb(url, 900)).toContain("w_1080");
  });
  it("leaves non-Cloudinary urls alone and uses jpg for social previews", () => {
    expect(imgUrl("/local.png", 640)).toBe("/local.png");
    expect(imgSrcSet("/local.png", [320])).toBeUndefined();
    expect(variant.social(url)).toContain("f_jpg");
  });
});
