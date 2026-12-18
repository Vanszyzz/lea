import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync("src/routes/index.tsx", "utf8");
const imports = new Map([...source.matchAll(/import (\w+) from "(@\/assets\/[^\"]+)"/g)].map(match => [match[1], match[2]]));
const galleryNames = source.match(/const photos = \[([^\]]+)\]/)?.[1]?.split(",").map(name => name.trim()) ?? [];
const storyBlock = source.match(/const stories = \[([^\]]+)\]/)?.[1] ?? "";
const storyNames = [...storyBlock.matchAll(/image: (\w+)/g)].map(match => match[1]);
const postBlock = source.match(/const posts = \[([\s\S]*?)\];/)?.[1] ?? "";
const postNames = [...postBlock.matchAll(/(?:image|secondImage): (\w+)/g)].map(match => match[1]);

describe("Profile photo allocation", () => {
  it("uses six unique story photos", () => {
    expect(storyNames).toHaveLength(6);
    expect(new Set(storyNames.map(name => imports.get(name))).size).toBe(6);
  });
  it("uses nine unique gallery photos", () => {
    expect(galleryNames).toHaveLength(9);
    expect(new Set(galleryNames.map(name => imports.get(name))).size).toBe(9);
  });
  it("uses fifteen distinct assets across stories and gallery", () => {
    const assets = [...storyNames, ...galleryNames].map(name => imports.get(name));
    expect(assets).not.toContain(undefined);
    expect(new Set(assets).size).toBe(15);
  });
  it("reuses gallery photos for the three two-photo posts", () => {
    expect(postNames).toHaveLength(6);
    for (const name of postNames) expect(galleryNames).toContain(name);
  });
});