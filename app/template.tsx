"use client";

import { motion } from "framer-motion";

/** Dezenter Seitenübergang: 250 ms Einblenden mit 8 px Versatz, ohne Bounce. */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
