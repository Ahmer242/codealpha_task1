import { describe, expect, it } from "vitest";
import { createCommentInputSchema, createPostInputSchema, updatePostInputSchema } from "./post.js";

describe("post and comment schemas", () => {
  it("validates createPostInputSchema requiring text or image", () => {
    expect(() => createPostInputSchema.parse({ content: "   " })).toThrow();
    expect(createPostInputSchema.parse({ content: "Hello Circle" }).content).toBe("Hello Circle");
    expect(
      createPostInputSchema.parse({
        content: "",
        uploadPath: "tmp/u/1",
        imageAlt: "Sunset",
      }).uploadPath,
    ).toBe("tmp/u/1");
  });

  it("validates updatePostInputSchema and rejects empty update or unknown imagePath", () => {
    expect(() => updatePostInputSchema.parse({})).toThrow();
    expect(() => updatePostInputSchema.parse({ imagePath: "hacked" })).toThrow();
    expect(updatePostInputSchema.parse({ content: "", imageAlt: null })).toEqual({
      content: "",
      imageAlt: null,
    });
  });

  it("validates comment length limits", () => {
    expect(() => createCommentInputSchema.parse({ content: "" })).toThrow();
    expect(() => createCommentInputSchema.parse({ content: "a".repeat(301) })).toThrow();
    expect(createCommentInputSchema.parse({ content: "Nice post!" }).content).toBe("Nice post!");
  });
});
