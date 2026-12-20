"use client";

import { useRef, useState, type ReactNode, type UIEvent } from "react";

type SwipeCarouselProps = {
  children: ReactNode;
  /** Un libellé par élément : sert aux indicateurs (accessibilité). */
  labels: string[];
  ariaLabel: string;
  /**
   * Classes du conteneur : marges négatives / padding pour déborder jusqu'au
   * bord de l'écran, `gap-*`, et la grille à partir de `md` (ex. `md:grid-cols-3`).
   * Chaque enfant définit sa propre largeur mobile (ex. `w-[84%] shrink-0 snap-center`).
   */
  trackClassName?: string;
};

/**
 * Mobile : carrousel horizontal (swipe tactile avec inertie + scroll-snap) et
 * indicateurs cliquables. À partir de `md` : grille, indicateurs masqués.
 */
export default function SwipeCarousel({
  children,
  labels,
  ariaLabel,
  trackClassName = "",
}: SwipeCarouselProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  // Distance entre deux cartes (largeur + gap), mesurée sur le DOM.
  const getStep = () => {
    const items = trackRef.current?.children;
    if (!items || items.length < 2) return 0;
    return (items[1] as HTMLElement).offsetLeft - (items[0] as HTMLElement).offsetLeft;
  };

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const step = getStep();
    if (!step) return;
    const index = Math.round(event.currentTarget.scrollLeft / step);
    setActive(Math.min(Math.max(index, 0), labels.length - 1));
  };

  const goTo = (index: number) => {
    trackRef.current?.scrollTo({ left: index * getStep(), behavior: "smooth" });
  };

  return (
    <>
      <div
        ref={trackRef}
        onScroll={handleScroll}
        role="group"
        aria-roledescription="carrousel"
        aria-label={ariaLabel}
        className={`flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] md:grid md:overflow-visible [&::-webkit-scrollbar]:hidden ${trackClassName}`}
      >
        {children}
      </div>

      <div className="mt-4 flex items-center justify-center gap-2 md:hidden">
        {labels.map((label, index) => (
          <button
            key={label}
            type="button"
            onClick={() => goTo(index)}
            aria-label={`Afficher : ${label}`}
            aria-current={active === index}
            className={`h-2 rounded-full transition-all duration-300 ${
              active === index ? "w-6 bg-white" : "w-2 bg-white/40"
            }`}
          />
        ))}
      </div>
    </>
  );
}
