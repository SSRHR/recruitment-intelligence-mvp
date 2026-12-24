import { useEffect, useState } from "react";
import { motion, animate } from "framer-motion";

export const APPLE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const APPLE_SPRING = {
  type: "spring" as const,
  stiffness: 420,
  damping: 34,
  mass: 0.8,
};

export function AnimatedScore({ value, className }: { value: number; className?: string }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const controls = animate(0, value, {
      duration: 0.75,
      ease: APPLE_EASE,
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [value]);

  return <span className={className}>{display}</span>;
}

export function CriterionBar({
  ratio,
  status,
  delay = 0,
}: {
  ratio: number;
  status: "Strong" | "Partial" | "Gap";
  delay?: number;
}) {
  const colorClass =
    status === "Strong"
      ? "bg-emerald-600"
      : status === "Partial"
      ? "bg-amber-500"
      : "bg-red-500";

  return (
    <div className="h-1.5 w-full bg-slate-900/[0.06] rounded-full overflow-hidden mt-2">
      <motion.div
        className={`h-full rounded-full origin-left ${colorClass}`}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: Math.max(0.02, Math.min(1, ratio)) }}
        transition={{ duration: 0.6, delay, ease: APPLE_EASE }}
      />
    </div>
  );
}
