import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useRef, type MutableRefObject } from 'react';
import { Mesh, TextureLoader, SRGBColorSpace } from 'three';

function Photograph({ image, pointer, moving, onReady }: { image: string; pointer: MutableRefObject<{ x: number; y: number }>; moving: boolean; onReady: () => void }) {
  const texture = useLoader(TextureLoader, image);
  const mesh = useRef<Mesh>(null);
  const time = useRef(0);
  const signalled = useRef(false);
  const { size } = useThree();
  texture.colorSpace = SRGBColorSpace;
  const source = texture.image as HTMLImageElement;
  const ratio = Math.max(size.width / source.width, size.height / source.height);
  const width = source.width * ratio * 1.045;
  const height = source.height * ratio * 1.045;
  const x = size.width < 768 ? (size.width - width) * .23 : 0;
  useFrame((_, rawDelta) => {
    if (!mesh.current) return;
    const dt = Math.min(rawDelta, .05);
    if (moving) time.current += dt;
    const damping = 1 - Math.exp(-4 * dt);
    const targetX = moving ? pointer.current.x * 10 + Math.sin(time.current * .65) * 3 : 0;
    const targetY = moving ? pointer.current.y * 7 + Math.sin(time.current * .8) * 2 : 0;
    mesh.current.position.x += (x + targetX - mesh.current.position.x) * damping;
    mesh.current.position.y += (targetY - mesh.current.position.y) * damping;
    mesh.current.rotation.y += ((moving ? pointer.current.x * .018 : 0) - mesh.current.rotation.y) * damping;
    mesh.current.rotation.x += ((moving ? -pointer.current.y * .012 : 0) - mesh.current.rotation.x) * damping;
    if (!signalled.current) { signalled.current = true; requestAnimationFrame(onReady); }
  });
  useEffect(() => () => { texture.dispose(); }, [texture]);
  return <mesh ref={mesh} position={[x, 0, 0]}><planeGeometry args={[width, height]} /><meshBasicMaterial map={texture} toneMapped={false} /></mesh>;
}

export default function HeroPhotoScene({ image, pointer, moving, onReady }: { image: string; pointer: MutableRefObject<{ x: number; y: number }>; moving: boolean; onReady: () => void }) {
  return <Canvas orthographic camera={{ position: [0, 0, 100], zoom: 1, near: .1, far: 2000 }} dpr={[1, 1.5]} flat gl={{ alpha: true, antialias: false }} fallback={null}><Suspense fallback={null}><Photograph image={image} pointer={pointer} moving={moving} onReady={onReady} /></Suspense></Canvas>;
}