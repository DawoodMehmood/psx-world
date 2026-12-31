import { useEffect, useState } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';

/** Something printed on a landmark, as a texture. `draw` runs at once and again when the site's font has loaded. */
export function usePrint(draw: (c: HTMLCanvasElement) => void, width: number, height: number): CanvasTexture {
  const [print] = useState(() => {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    draw(c);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    return { c, t };
  });
  useEffect(() => {
    let gone = false;
    document.fonts.load('700 100px Fredoka').then(
      () => {
        if (gone) return;
        draw(print.c);
        print.t.needsUpdate = true;
      },
      () => {},
    );
    return () => {
      gone = true;
      print.t.dispose();
    };
  }, [print, draw]);
  return print.t;
}
