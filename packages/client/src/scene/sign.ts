import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';

interface SignOptions {
  background: string;
  ink: string;
  /** Largeur sur hauteur du panneau, pour ne pas étirer les lettres. */
  ratio: number;
}

const HEIGHT = 384;

function paintSign(title: string, tagline: string, { background, ink, ratio }: SignOptions): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.height = HEIGHT;
  canvas.width = Math.round(HEIGHT * ratio);
  const context = canvas.getContext('2d');
  if (context) {
    const { width } = canvas;
    context.fillStyle = background;
    context.fillRect(0, 0, width, HEIGHT);
    context.strokeStyle = ink;
    context.lineWidth = 10;
    context.strokeRect(16, 16, width - 32, HEIGHT - 32);
    context.fillStyle = ink;
    context.textAlign = 'center';
    context.font = '138px "Lilita One", sans-serif';
    context.fillText(title, width / 2, tagline ? 195 : 240, width - 90);
    context.font = '800 48px Nunito, sans-serif';
    context.fillText(tagline, width / 2, 290, width - 90);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 16;
  return texture;
}

/** Texte peint sur une texture. L'écran de connexion a déjà chargé les polices. */
export function useSign(title: string, tagline: string, { background, ink, ratio }: SignOptions): CanvasTexture {
  const texture = useMemo(() => paintSign(title, tagline, { background, ink, ratio }), [title, tagline, background, ink, ratio]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}
