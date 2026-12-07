import { describe, expect, it } from "vitest";
import { mipLevelsNeeded } from "../../renderer/shader/gl/mipLevels";

const s = (width: number, height: number) => ({ width, height });

describe("mipLevelsNeeded", () => {
  it("1080p into 480 lines needs 2 levels (LOD ~0.58 reads 0-1, one spare)", () => {
    expect(mipLevelsNeeded(s(1920, 1080), s(640, 480))).toBe(2);
  });
  it("4K into 480 lines needs 3 levels", () => {
    expect(mipLevelsNeeded(s(3840, 2160), s(640, 480))).toBe(3);
    expect(mipLevelsNeeded(s(3840, 2160), s(640, 360))).toBe(3);
    expect(mipLevelsNeeded(s(3840, 2160), s(320, 240))).toBe(4);
  });
  it("same size or upscaling builds no mips", () => {
    expect(mipLevelsNeeded(s(640, 480), s(640, 480))).toBe(0);
    expect(mipLevelsNeeded(s(320, 240), s(640, 480))).toBe(0);
  });
  it("uses the larger axis ratio", () => {
    expect(mipLevelsNeeded(s(640, 4000), s(640, 500))).toBe(3);
  });
  it("odd sizes and degenerate targets stay in range", () => {
    expect(mipLevelsNeeded(s(1281, 721), s(641, 361))).toBe(1);
    expect(mipLevelsNeeded(s(7, 5), s(1, 1))).toBe(2);
    expect(mipLevelsNeeded(s(4096, 4096), s(0, 0))).toBe(12);
    expect(mipLevelsNeeded(s(1, 1), s(1, 1))).toBe(0);
  });
});
