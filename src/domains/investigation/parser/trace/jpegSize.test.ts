import { describe, expect, it } from "bun:test";

import { jpegSizeOf } from "./jpegSize.js";

const startOfImage = [0xff, 0xd8];
const app0 = [0xff, 0xe0, 0x00, 0x06, 0x4a, 0x46, 0x49, 0x46];
const huffmanTable = [0xff, 0xc4, 0x00, 0x04, 0x00, 0x00];
const startOfScan = [
  0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00,
];

const frameHeader = ({
  height,
  marker,
  width,
}: {
  height: number;
  marker: number;
  width: number;
}) => [
  0xff,
  marker,
  0x00,
  0x0b,
  0x08,
  height >> 8,
  height & 0xff,
  width >> 8,
  width & 0xff,
  0x01,
  0x01,
  0x11,
  0x00,
];

const jpegOf = (...segments: number[][]) =>
  Uint8Array.from([...startOfImage, ...segments.flat()]);

describe("jpegSizeOf", () => {
  it("reads the size of a baseline JPEG after its app segment", () => {
    expect(
      jpegSizeOf(
        jpegOf(app0, frameHeader({ height: 450, marker: 0xc0, width: 800 })),
      ),
    ).toEqual({ height: 450, width: 800 });
  });

  it("reads a progressive frame and skips a Huffman table that shares the frame marker range", () => {
    expect(
      jpegSizeOf(
        jpegOf(
          huffmanTable,
          frameHeader({ height: 720, marker: 0xc2, width: 1280 }),
        ),
      ),
    ).toEqual({ height: 720, width: 1280 });
  });

  it("skips fill bytes between segments", () => {
    expect(
      jpegSizeOf(
        jpegOf(
          app0,
          [0xff],
          frameHeader({ height: 10, marker: 0xc1, width: 20 }),
        ),
      ),
    ).toEqual({ height: 10, width: 20 });
  });

  it("is unreadable for bytes that are not a JPEG", () => {
    expect(
      jpegSizeOf(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])),
    ).toBe("unreadable");
  });

  it("is unreadable when the image data starts before any frame header", () => {
    expect(jpegSizeOf(jpegOf(app0, startOfScan))).toBe("unreadable");
  });

  it("is unreadable when the bytes end inside the frame header", () => {
    expect(
      jpegSizeOf(
        jpegOf(
          app0,
          frameHeader({ height: 450, marker: 0xc0, width: 800 }).slice(0, 6),
        ),
      ),
    ).toBe("unreadable");
  });

  it("is unreadable when a frame header declares no pixels", () => {
    expect(
      jpegSizeOf(jpegOf(frameHeader({ height: 0, marker: 0xc0, width: 800 }))),
    ).toBe("unreadable");
  });

  it("reads the size after a long run of fill bytes", () => {
    expect(
      jpegSizeOf(
        jpegOf(
          app0,
          Array.from({ length: 200_000 }, () => 0xff),
          frameHeader({ height: 450, marker: 0xc0, width: 800 }),
        ),
      ),
    ).toEqual({ height: 450, width: 800 });
  });

  it("is unreadable when the bytes end right after the frame's dimensions", () => {
    expect(
      jpegSizeOf(
        jpegOf(
          app0,
          frameHeader({ height: 450, marker: 0xc0, width: 800 }).slice(0, 9),
        ),
      ),
    ).toBe("unreadable");
  });

  it("is unreadable when the frame header declares a length too short for its dimensions", () => {
    const frame = frameHeader({ height: 450, marker: 0xc0, width: 800 });

    expect(
      jpegSizeOf(
        jpegOf(app0, [...frame.slice(0, 2), 0x00, 0x07, ...frame.slice(4)]),
      ),
    ).toBe("unreadable");
  });

  it("is unreadable when the frame header ends before its component descriptors", () => {
    const frame = frameHeader({ height: 450, marker: 0xc0, width: 800 });

    expect(
      jpegSizeOf(
        jpegOf(app0, [...frame.slice(0, 2), 0x00, 0x08, ...frame.slice(4, 10)]),
      ),
    ).toBe("unreadable");
  });

  it("is unreadable when the frame header declares no components", () => {
    const frame = frameHeader({ height: 450, marker: 0xc0, width: 800 });

    expect(
      jpegSizeOf(
        jpegOf(app0, [
          ...frame.slice(0, 2),
          0x00,
          0x08,
          ...frame.slice(4, 9),
          0x00,
        ]),
      ),
    ).toBe("unreadable");
  });

  it("is unreadable when a one-component frame header declares more than its exact length", () => {
    const frame = frameHeader({ height: 450, marker: 0xc0, width: 800 });

    expect(
      jpegSizeOf(
        jpegOf(app0, [
          ...frame.slice(0, 2),
          0x00,
          0x0c,
          ...frame.slice(4),
          0x00,
        ]),
      ),
    ).toBe("unreadable");
  });
});
