// Animate a small dot flying from the clicked button to the header cart icon.
export function triggerFlyToCart(
  sourceEl?: HTMLElement | null,
  onComplete?: () => void
): void {
  if (typeof window === "undefined") {
    onComplete?.();
    return;
  }
  const cartEl = document.getElementById("kv-header-cart-btn");
  if (!cartEl) {
    onComplete?.();
    return;
  }

  const startRect = sourceEl?.getBoundingClientRect() ?? {
    left: window.innerWidth / 2,
    top: window.innerHeight / 2,
    width: 0,
    height: 0,
  };
  const endRect = cartEl.getBoundingClientRect();

  const startX = startRect.left + startRect.width / 2;
  const startY = startRect.top + startRect.height / 2;
  const endX = endRect.left + endRect.width / 2;
  const endY = endRect.top + endRect.height / 2;

  const dot = document.createElement("div");
  dot.style.position = "fixed";
  dot.style.left = `${startX - 10}px`;
  dot.style.top = `${startY - 10}px`;
  dot.style.width = "20px";
  dot.style.height = "20px";
  dot.style.borderRadius = "9999px";
  dot.style.background = "#0284c7";
  dot.style.boxShadow = "0 6px 18px rgba(2, 132, 199, 0.45)";
  dot.style.border = "2px solid #ffffff";
  dot.style.zIndex = "9999";
  dot.style.pointerEvents = "none";
  document.body.appendChild(dot);

  const midX = (startX + endX) / 2;
  const midY = Math.min(startY, endY) - 60;

  const anim = dot.animate(
    [
      { transform: "translate(0, 0) scale(1)", opacity: 1 },
      {
        transform: `translate(${midX - startX}px, ${midY - startY}px) scale(1.15)`,
        opacity: 0.95,
        offset: 0.5,
      },
      {
        transform: `translate(${endX - startX}px, ${endY - startY}px) scale(0.35)`,
        opacity: 0.2,
      },
    ],
    {
      duration: 900,
      easing: "cubic-bezier(0.4, 0, 0.2, 1)",
    }
  );

  anim.onfinish = () => {
    dot.remove();
    cartEl.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(1.18)" },
        { transform: "scale(1)" },
      ],
      { duration: 320, easing: "ease-out" }
    );
    if (onComplete) {
      setTimeout(onComplete, 500);
    }
  };
}
