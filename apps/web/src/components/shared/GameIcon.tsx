import { useState } from "react";
import { iconUrl } from "@/lib/api";
import { cn } from "@/lib/utils";

interface GameIconProps {
  path: string;
  size?: number;
  className?: string;
}

type LoadState = { path: string; status: "loaded" | "failed" };

const loadedPaths = new Set<string>();

export function GameIcon({ path, size = 32, className }: GameIconProps) {
  const [load, setLoad] = useState<LoadState>();
  const status = load?.path === path ? load.status : loadedPaths.has(path) ? "loaded" : "loading";
  const markLoaded = () => {
    loadedPaths.add(path);
    setLoad({ path, status: "loaded" });
  };

  if (!path) {
    return (
      <span
        className={cn("inline-block shrink-0 rounded-md bg-muted", className)}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <img
      key={path}
      ref={(img) => {
        if (status === "loading" && img?.complete && img.naturalWidth > 0) {
          markLoaded();
        }
      }}
      src={iconUrl(path)}
      width={size}
      height={size}
      alt=""
      loading="lazy"
      crossOrigin="anonymous"
      onLoad={markLoaded}
      onError={() => setLoad({ path, status: "failed" })}
      data-state={status}
      className={cn(
        "shrink-0 [image-rendering:pixelated]",
        status !== "loaded" && "rounded-md bg-muted",
        status === "loading" && "animate-pulse",
        className,
      )}
    />
  );
}
