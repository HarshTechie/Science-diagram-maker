import { useEffect, useState } from 'react';
import DOMPurify from 'dompurify';
import { Maximize2, X } from 'lucide-react';

/**
 * Renders SVG safely: DOMPurify strips scripts, event handlers and foreignObject.
 * The SVG is embedded as an <img> data URL in the preview, which means browsers never
 * execute scripts from it even if sanitisation were bypassed.
 */
export function sanitizeSvg(svg: string): string {
  return DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: false }, FORBID_TAGS: ['script', 'foreignObject'] });
}

function toDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sanitizeSvg(svg))}`;
}

export function DiagramPreview({ svg, title }: { svg: string | null; title: string }) {
  const [enlarged, setEnlarged] = useState(false);

  useEffect(() => {
    if (!enlarged) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setEnlarged(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enlarged]);

  if (!svg) {
    return (
      <div className="flex aspect-[8/5] w-full items-center justify-center rounded-md border border-dashed border-stone-300 bg-stone-50 text-xs text-stone-500">
        No diagram saved
      </div>
    );
  }

  const src = toDataUrl(svg);
  return (
    <>
      <div className="group relative w-full overflow-hidden rounded-md border border-stone-200 bg-white">
        <img src={src} alt={`${title} diagram`} className="aspect-[8/5] w-full object-contain" />
        <button
          type="button"
          onClick={() => setEnlarged(true)}
          className="absolute right-2 top-2 inline-flex items-center gap-1 rounded bg-white/90 px-2 py-1 text-xs text-stone-700 shadow-sm ring-1 ring-stone-200 hover:bg-white"
        >
          <Maximize2 size={12} aria-hidden /> Enlarge
        </button>
      </div>
      {enlarged && (
        <div role="dialog" aria-modal="true" aria-label={`${title} enlarged`} className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-4" onClick={() => setEnlarged(false)}>
          <div className="relative w-full max-w-4xl rounded-lg bg-white p-4" onClick={(e) => e.stopPropagation()}>
            <button type="button" aria-label="Close enlarged preview" onClick={() => setEnlarged(false)} className="absolute right-3 top-3 rounded p-1 text-stone-600 hover:bg-stone-100">
              <X size={18} />
            </button>
            <img src={src} alt={`${title} diagram, enlarged`} className="aspect-[8/5] w-full object-contain" />
          </div>
        </div>
      )}
    </>
  );
}
