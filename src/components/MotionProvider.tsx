"use client";

import { MotionConfig } from "framer-motion";

// Respecte la préférence système « réduire les animations » pour toutes les
// animations Framer Motion du site (transformations désactivées, opacité conservée).
export default function MotionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
