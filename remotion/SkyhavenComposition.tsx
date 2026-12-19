import React, { useMemo } from "react";
import { AbsoluteFill, Sequence, spring, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import gsap from "gsap";

export const SkyhavenArchipelagoTrailer: React.FC<{
  farmTitle: string;
  day: number;
  gold: number;
  wood: number;
  ore: number;
}> = ({ farmTitle = "Skyhaven Archipelago", day = 1, gold = 160, wood = 4, ore = 2 }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();

  const anim = useMemo(() => ({ islandY: 0 }), []);
  const tl = useMemo(() => {
    const t = gsap.timeline({ paused: true });
    t.fromTo(anim, { islandY: -0.22 }, { islandY: 0.18, duration: 3, ease: "sine.inOut" }, 0);
    return t;
  }, [anim]);

  tl.time(frame / fps);
  const camAzimuth = interpolate(frame, [0, 180], [1.22, 0.35]);
  const titleSpring = spring({ frame, fps, config: { damping: 11, stiffness: 130 } });

  return (
    <AbsoluteFill style={{ background: "linear-gradient(180deg, #2563eb, #fef3c7)" }}>
      <ThreeCanvas
        width={width}
        height={height}
        camera={{ position: [Math.sin(camAzimuth) * 24, 11, Math.cos(camAzimuth) * 24], fov: 42 }}
      >
        <ambientLight intensity={0.72} />
        <directionalLight position={[16, 15, -26]} intensity={1.08} />
        <group position={[0, anim.islandY, 0]}>
          <mesh position={[-5.75, 0, 0]}><boxGeometry args={[9.3, 1, 13.2]} /><meshLambertMaterial color="#5cb85c" /></mesh>
          <mesh position={[5.75, 0, 0]}><boxGeometry args={[9.3, 1, 13.2]} /><meshLambertMaterial color="#5cb85c" /></mesh>
        </group>
      </ThreeCanvas>
      <Sequence from={0} durationInFrames={60}>
        <div style={{ transform: `translateY(${(1 - titleSpring) * -45}px)`, padding: 32, color: "#fff" }}>
          <h1>{farmTitle} — Day {day} ({gold}G | {wood} Wood | {ore} Crystal)</h1>
        </div>
      </Sequence>
    </AbsoluteFill>
  );
};
