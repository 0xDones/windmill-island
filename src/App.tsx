import { useEffect, useState, type CSSProperties } from "react";
import islandUrl from "./assets/island.png";
import { CloudLayer } from "./CloudLayer";
import type { View } from "./clouds";
import { ISLAND, SKY_GRADIENT, STAGE } from "./scene";
import { useClouds } from "./useClouds";
import { Windmill } from "./Windmill";

function measureView(): View {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const scale = Math.min(width / STAGE.width, height / STAGE.height);
  return { width, height, scale, stageTop: (height - STAGE.height * scale) / 2 };
}

export function App() {
  const [view, setView] = useState(measureView);
  const { clouds, onCloudGone } = useClouds(view);

  useEffect(() => {
    const onResize = () => setView(measureView());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const back = clouds.filter((c) => c.depth === "back");
  const bank = clouds.filter((c) => c.depth === "bank").sort((a, b) => a.row - b.row);
  const front = clouds.filter((c) => c.depth === "front");

  const sceneStyle = { background: SKY_GRADIENT, "--s": view.scale } as CSSProperties;

  return (
    <main className="scene" style={sceneStyle} aria-label="A windmill on a floating island, drifting among clouds">
      <CloudLayer clouds={back} onGone={onCloudGone} />
      <CloudLayer clouds={bank} onGone={onCloudGone} />
      <div className="low-haze" />
      <div className="stage" style={{ width: STAGE.width, height: STAGE.height }}>
        <div className="float">
          <div className="sway">
            <img
              className="island"
              src={islandUrl}
              alt=""
              style={{ left: ISLAND.x, top: ISLAND.y, width: ISLAND.width, height: ISLAND.height }}
            />
            <Windmill />
          </div>
        </div>
      </div>
      <CloudLayer clouds={front} onGone={onCloudGone} />
    </main>
  );
}
