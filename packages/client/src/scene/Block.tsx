interface BlockProps {
  size: [number, number, number];
  color: string;
  position: [number, number, number];
}

/** Brique de base des machines : une boîte unie. */
export function Block({ size, color, position }: BlockProps) {
  return (
    <mesh castShadow receiveShadow position={position}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.7} />
    </mesh>
  );
}
