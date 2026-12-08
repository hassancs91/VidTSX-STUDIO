// The packages TSX source sent through the door may import (T30): the ones the
// app ships and a render can use. Each is a production dependency of the app,
// so the render bundle resolves it (shipped-packages.test.ts holds the list to
// package.json). Subpaths of a listed package (`@remotion/transitions/fade`,
// `react/jsx-runtime`) count as that package.

export const SHIPPED_PACKAGES: readonly string[] = [
  'react',
  'react-dom',
  'remotion',
  '@remotion/animated-emoji',
  '@remotion/fonts',
  '@remotion/gif',
  '@remotion/google-fonts',
  '@remotion/layout-utils',
  '@remotion/light-leaks',
  '@remotion/lottie',
  '@remotion/media',
  '@remotion/media-utils',
  '@remotion/motion-blur',
  '@remotion/noise',
  '@remotion/paths',
  '@remotion/shapes',
  '@remotion/three',
  '@remotion/transitions',
  '@react-three/drei',
  '@react-three/fiber',
  '@react-three/postprocessing',
  'three',
  'postprocessing',
  'chroma-js',
  'd3',
  'simplex-noise',
  'roughjs',
  'katex',
  'lottie-web',
  'matter-js',
  'cannon-es',
  'planck',
  'opentype.js',
  'prism-react-renderer',
  'lucide-react',
  'react-simple-maps',
  'topojson-client',
  'world-atlas',
  'tone',
  'zod',
];

/** The package a bare specifier names (`@scope/pkg/sub` -> `@scope/pkg`). */
export function packageOf(spec: string): string {
  const parts = spec.split('/');
  return spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
}

export function isShippedPackage(spec: string): boolean {
  return SHIPPED_PACKAGES.includes(packageOf(spec));
}
