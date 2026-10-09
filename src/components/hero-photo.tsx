import { Component, Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react';
const HeroPhotoScene = lazy(() => import('./hero-photo-scene'));

class PhotoFallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() { return this.state.failed ? null : this.props.children; }
}

export function HeroPhoto({ image, alt, active, moving, priority }: { image: string; alt: string; active: boolean; moving: boolean; priority: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(true);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setEnabled(!reduced.matches);
    update(); reduced.addEventListener('change', update);
    const node = host.current;
    const section = node?.closest('section');
    if (!node || !section) return () => reduced.removeEventListener('change', update);
    const move = (event: PointerEvent) => {
      const rect = section.getBoundingClientRect();
      pointer.current = { x: (event.clientX - rect.left) / rect.width * 2 - 1, y: (event.clientY - rect.top) / rect.height * 2 - 1 };
    };
    const reset = () => { pointer.current = { x: 0, y: 0 }; };
    section.addEventListener('pointermove', move);
    section.addEventListener('pointerleave', reset);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry?.isIntersecting ?? false));
    observer.observe(node);
    return () => { reduced.removeEventListener('change', update); observer.disconnect(); section.removeEventListener('pointermove', move); section.removeEventListener('pointerleave', reset); };
  }, []);
  useEffect(() => { setReady(false); }, [active, enabled]);
  return <div ref={host} className="hero-photo absolute inset-0 pointer-events-none">
    <img src={image} alt={alt} width={1920} height={900} fetchPriority={priority ? 'high' : 'auto'} className="absolute inset-0 size-full object-cover object-[73%_center] md:object-center" />
    {enabled && active && visible && <div className={`absolute inset-0 transition-opacity duration-700 ${ready ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true"><PhotoFallback><Suspense fallback={null}><HeroPhotoScene image={image} pointer={pointer} moving={moving} onReady={() => setReady(true)} /></Suspense></PhotoFallback></div>}
  </div>;
}