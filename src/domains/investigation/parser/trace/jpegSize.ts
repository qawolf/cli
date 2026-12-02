type ImageSize = { height: number; width: number };

const maxSegmentsBeforeFrame = 256;
const markersInFrameRangeThatAreNotFrames = new Set([0xc4, 0xc8, 0xcc]);
const startOfScan = 0xda;
const endOfImage = 0xd9;
const minFrameHeaderLength = 8;

const isStartOfFrame = (marker: number) =>
  marker >= 0xc0 &&
  marker <= 0xcf &&
  !markersInFrameRangeThatAreNotFrames.has(marker);

function markerOffsetAfter({
  bytes,
  offset,
}: {
  bytes: Uint8Array;
  offset: number;
}): number | "unreadable" {
  if (bytes[offset] !== 0xff) return "unreadable";
  const fillLength = bytes.subarray(offset).findIndex((byte) => byte !== 0xff);
  return fillLength === -1 ? "unreadable" : offset + fillLength;
}

type Segment =
  | { size: ImageSize | "unreadable"; type: "frame" }
  | { nextOffset: number; type: "other" };

function segmentAt({
  bytes,
  offset,
  view,
}: {
  bytes: Uint8Array;
  offset: number;
  view: DataView;
}): Segment | "unreadable" {
  const markerOffset = markerOffsetAfter({ bytes, offset });
  if (markerOffset === "unreadable" || markerOffset + 3 > bytes.length)
    return "unreadable";
  const marker = view.getUint8(markerOffset);
  if (marker === startOfScan || marker === endOfImage) return "unreadable";
  const lengthOffset = markerOffset + 1;
  const segmentLength = view.getUint16(lengthOffset);
  if (segmentLength < 2 || lengthOffset + segmentLength > bytes.length)
    return "unreadable";
  if (!isStartOfFrame(marker))
    return { nextOffset: lengthOffset + segmentLength, type: "other" };
  if (segmentLength < minFrameHeaderLength)
    return { size: "unreadable", type: "frame" };
  const componentCount = view.getUint8(lengthOffset + 7);
  if (
    componentCount === 0 ||
    segmentLength !== minFrameHeaderLength + 3 * componentCount
  )
    return { size: "unreadable", type: "frame" };
  const height = view.getUint16(lengthOffset + 3);
  const width = view.getUint16(lengthOffset + 5);
  return {
    size: height > 0 && width > 0 ? { height, width } : "unreadable",
    type: "frame",
  };
}

export function jpegSizeOf(bytes: Uint8Array): ImageSize | "unreadable" {
  if (bytes.length < 2 || bytes[0] !== 0xff || bytes[1] !== 0xd8)
    return "unreadable";
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;
  for (let segments = 0; segments < maxSegmentsBeforeFrame; segments += 1) {
    const segment = segmentAt({ bytes, offset, view });
    if (segment === "unreadable") return "unreadable";
    if (segment.type === "frame") return segment.size;
    offset = segment.nextOffset;
  }
  return "unreadable";
}
