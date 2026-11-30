"use client";

import { ConvexProvider, ConvexReactClient } from "convex/react";
import { ReactNode } from "react";

if (process.env.NEXT_PUBLIC_FLEETCORE_ENVIRONMENT === "development") {
  const url = new URL(process.env.NEXT_PUBLIC_CONVEX_URL ?? "");
  if (url.origin !== "http://127.0.0.1:3520") throw new Error("The isolated development app requires its synthetic local backend.");
}
const convex = new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  return <ConvexProvider client={convex}>
    {process.env.NEXT_PUBLIC_FLEETCORE_ENVIRONMENT === "development" && <div role="status" className="bg-amber-200 px-3 py-2 text-center text-sm font-semibold text-black">Development copy · synthetic data · external delivery disabled</div>}
    {children}
  </ConvexProvider>;
}
