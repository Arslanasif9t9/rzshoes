import { useEffect, useRef, useState } from 'react';

/** Photo-based 3D presentation; this is not a fabricated 360° product model. */
export function ProductMotionView({ image, name, moving = true }: { image: string; name: string; moving?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    let disposed = false;
    let cleanup = () => {};
    setReady(false);
    void import('three').then(THREE => {
      if (disposed) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true }); } catch { return; }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      node.appendChild(renderer.domElement);
      renderer.domElement.setAttribute('aria-label', `${name} motion view`);
      renderer.domElement.setAttribute('role', 'img');
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(35, 1, .1, 20);
      camera.position.z = 4.6;
      const geometry = new THREE.PlaneGeometry(2.7, 2.7, 24, 24);
      const material = new THREE.MeshBasicMaterial({ transparent: true });
      const photo = new THREE.Mesh(geometry, material);
      scene.add(photo);
      let texture: InstanceType<typeof THREE.Texture> | undefined;
      new THREE.TextureLoader().load(image, loaded => {
        if (disposed) { loaded.dispose(); return; }
        texture = loaded;
        loaded.colorSpace = THREE.SRGBColorSpace;
        material.map = loaded;
        material.needsUpdate = true;
        setReady(true);
      });
      const resize = () => {
        const { width, height } = node.getBoundingClientRect();
        if (!width || !height) return;
        renderer.setSize(width, height);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      };
      const observer = new ResizeObserver(resize);
      observer.observe(node);
      resize();
      let targetX = 0, targetY = 0;
      const pointer = (event: PointerEvent) => {
        const rect = node.getBoundingClientRect();
        targetY = ((event.clientX - rect.left) / rect.width - .5) * .4;
        targetX = ((event.clientY - rect.top) / rect.height - .5) * -.25;
      };
      const leave = () => { targetX = 0; targetY = 0; };
      node.addEventListener('pointermove', pointer);
      node.addEventListener('pointerleave', leave);
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      renderer.setAnimationLoop(time => {
        if (moving && !reduced) {
          photo.rotation.y += (targetY + Math.sin(time * .0005) * .06 - photo.rotation.y) * .05;
          photo.rotation.x += (targetX - photo.rotation.x) * .05;
          photo.position.y = Math.sin(time * .0008) * .035;
        } else { photo.rotation.set(0, 0, 0); photo.position.y = 0; }
        renderer.render(scene, camera);
      });
      cleanup = () => {
        observer.disconnect();
        node.removeEventListener('pointermove', pointer);
        node.removeEventListener('pointerleave', leave);
        renderer.setAnimationLoop(null);
        texture?.dispose(); geometry.dispose(); material.dispose(); renderer.dispose();
        renderer.domElement.remove();
      };
    }).catch(() => {});
    return () => { disposed = true; cleanup(); };
  }, [image, name, moving]);
  return <div className="product-motion relative aspect-square w-full overflow-hidden"><img src={image} alt={name} className={`absolute inset-0 size-full object-contain transition-opacity duration-500 ${ready ? 'opacity-0' : 'opacity-100'}`} /><div ref={host} className="absolute inset-0" /></div>;
}