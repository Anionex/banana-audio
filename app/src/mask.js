// Rectangles use fractions of the visible spectrogram, measured from its top left.
function pixelRect(rect, width, height) {
  const x = Math.floor(rect.x * width),
    y = Math.floor(rect.y * height);
  return {
    x,
    y,
    w: Math.max(1, Math.ceil(rect.right * width) - x),
    h: Math.max(1, Math.ceil(rect.bottom * height) - y),
  };
}
function sheet(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function prepareMask(source, rect, protocol, keepSize = false) {
  // A square input also accommodates very short or unusually wide spectra.
  const side = Math.max(512, source.width, source.height);
  const width = keepSize ? source.width : side, height = keepSize ? source.height : side;
  const base = sheet(width, height), mask = sheet(width, height);
  const left = Math.floor((width - source.width) / 2),
    top = Math.floor((height - source.height) / 2);
  const ctx = base.getContext("2d");
  ctx.fillStyle = "black";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, left, top);
  const brush = mask.getContext("2d");
  brush.fillStyle = "black";
  brush.fillRect(0, 0, width, height);
  const region = pixelRect(rect, source.width, source.height);
  const x = left + region.x,
    y = top + region.y;
  if (protocol === "gemini") {
    brush.fillStyle = "white";
    brush.fillRect(x, y, region.w, region.h);
  } else {
    brush.clearRect(x, y, region.w, region.h);
  }
  function merge(original, edited) {
    const output = sheet(original.naturalWidth, original.naturalHeight);
    const dest = pixelRect(rect, output.width, output.height);
    const kx = edited.naturalWidth / width,
      ky = edited.naturalHeight / height;
    const out = output.getContext("2d");
    out.drawImage(original, 0, 0);
    out.drawImage(
      edited,
      x * kx,
      y * ky,
      region.w * kx,
      region.h * ky,
      dest.x,
      dest.y,
      dest.w,
      dest.h,
    );
    return output.toDataURL("image/png");
  }
  return { base, mask, merge };
}
