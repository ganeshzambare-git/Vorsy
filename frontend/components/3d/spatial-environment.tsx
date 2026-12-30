"use client";

import { Float, Sparkles } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import { useCameraOrbit } from "@/components/3d/orbit-controller";

function CameraRig({ isMobile }: { isMobile: boolean }) {
  const { camera } = useThree();
  const { cameraTarget, pointerOffset, scrollProgress } = useCameraOrbit();
  const targetVec = React.useMemo(() => new THREE.Vector3(), []);
  const lookAtVec = React.useMemo(() => new THREE.Vector3(), []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const orbitAngle = cameraTarget.azimuth + scrollProgress * Math.PI * 0.65;
    const pointerStrength = isMobile ? 0 : 0.65;
    const px = pointerOffset.x * pointerStrength;
    const py = pointerOffset.y * pointerStrength * 0.55;

    const desiredX =
      Math.sin(orbitAngle) * cameraTarget.distance + cameraTarget.offsetX + px;
    const desiredY =
      Math.sin(cameraTarget.elevation) * cameraTarget.distance * 0.45 +
      cameraTarget.offsetY +
      py;
    const desiredZ = Math.cos(orbitAngle) * cameraTarget.distance;

    targetVec.set(desiredX, desiredY, desiredZ);
    camera.position.lerp(targetVec, 1 - Math.exp(-3.2 * dt));

    lookAtVec.set(cameraTarget.offsetX * 0.35, cameraTarget.offsetY * 0.35, 0);
    camera.lookAt(lookAtVec);
  });

  return null;
}

export function FloatingObjects({ density = "full" }: { density?: "full" | "reduced" }) {
  const ringRef = React.useRef<THREE.Mesh>(null);
  const coreRef = React.useRef<THREE.Mesh>(null);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (ringRef.current) {
      ringRef.current.rotation.z += dt * 0.16;
      ringRef.current.rotation.x += dt * 0.08;
    }
    if (coreRef.current) {
      coreRef.current.rotation.y += dt * 0.2;
    }
  });

  return (
    <group>
      <Float speed={1.4} rotationIntensity={0.35} floatIntensity={0.8}>
        <mesh ref={coreRef} position={[2.1, 0.4, -1.2]}>
          <icosahedronGeometry args={[1.35, 1]} />
          <meshStandardMaterial
            color="#14B8A6"
            emissive="#0B1728"
            metalness={0.55}
            roughness={0.28}
            wireframe
          />
        </mesh>
      </Float>

      <Float speed={1.1} rotationIntensity={0.25} floatIntensity={0.6}>
        <mesh ref={ringRef} position={[-2.4, -0.5, -2.0]}>
          <torusGeometry args={[1.5, 0.045, 16, 64]} />
          <meshStandardMaterial
            color="#22D3EE"
            emissive="#14B8A6"
            emissiveIntensity={0.45}
            metalness={0.75}
            roughness={0.2}
          />
        </mesh>
      </Float>

      {density === "full" && (
        <>
          <Float speed={1.8} rotationIntensity={0.45} floatIntensity={0.9}>
            <mesh position={[-3.2, 1.8, -3.2]}>
              <octahedronGeometry args={[0.55, 0]} />
              <meshStandardMaterial
                color="#5EEAD4"
                metalness={0.5}
                roughness={0.25}
                transparent
                opacity={0.7}
              />
            </mesh>
          </Float>

          <Float speed={1.3} rotationIntensity={0.3} floatIntensity={0.7}>
            <mesh position={[3.6, -1.6, -2.8]}>
              <boxGeometry args={[0.75, 0.75, 0.75]} />
              <meshStandardMaterial
                color="#122338"
                emissive="#22D3EE"
                emissiveIntensity={0.25}
                metalness={0.6}
                roughness={0.2}
                wireframe
              />
            </mesh>
          </Float>
        </>
      )}

      <Sparkles
        count={density === "full" ? 70 : 28}
        scale={[14, 9, 8]}
        size={density === "full" ? 2.2 : 1.6}
        speed={0.35}
        opacity={0.55}
        color="#5EEAD4"
      />
    </group>
  );
}

export function SpatialEnvironment({
  density = "full",
  isMobile = false,
}: {
  density?: "full" | "reduced";
  isMobile?: boolean;
}) {
  return (
    <Canvas
      dpr={isMobile ? [1, 1.25] : [1, 1.75]}
      camera={{ position: [0, 0.6, 9.2], fov: 45, near: 0.1, far: 100 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      className="h-full w-full"
    >
      <ambientLight intensity={0.55} />
      <directionalLight position={[6, 8, 5]} intensity={1.15} color="#22D3EE" />
      <pointLight position={[-5, -4, 3]} intensity={0.85} color="#14B8A6" />
      <CameraRig isMobile={isMobile} />
      <FloatingObjects density={density} />
    </Canvas>
  );
}
