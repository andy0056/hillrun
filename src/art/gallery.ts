// Dev-only: renders every art spec for visual review. Loaded by /art-gallery.html.
import { renderArt } from './ArtKit';
import { ART_GROUPS } from './index';

const params = new URLSearchParams(location.search);
const only = params.get('group');
const zoom = Number(params.get('zoom') || 3);
const dark = params.has('dark');

for (const group of ART_GROUPS) {
  if (only && group.name !== only) continue;
  const h = document.createElement('h2');
  const specs = group.specs();
  h.textContent = `${group.name} (${specs.length})`;
  document.body.appendChild(h);
  const grid = document.createElement('div');
  grid.className = 'grid';
  document.body.appendChild(grid);
  for (const spec of specs) {
    const cell = document.createElement('div');
    cell.className = dark ? 'cell dark' : 'cell';
    const src = renderArt(spec);
    // Show at zoom x logical size (the texture is drawn at spec.scale x)
    const view = document.createElement('canvas');
    const maxW = 1000;
    const z = Math.min(zoom, maxW / spec.w);
    view.width = Math.round(spec.w * z);
    view.height = Math.round(spec.h * z);
    const vctx = view.getContext('2d')!;
    vctx.imageSmoothingEnabled = true;
    vctx.imageSmoothingQuality = 'high';
    vctx.drawImage(src, 0, 0, view.width, view.height);
    cell.appendChild(view);
    const label = document.createElement('div');
    label.className = 'label';
    label.textContent = `${spec.key}  ${spec.w}x${spec.h} @${spec.scale ?? 2}x`;
    cell.appendChild(label);
    grid.appendChild(cell);
  }
}
(window as unknown as { __GALLERY_READY__: boolean }).__GALLERY_READY__ = true;
