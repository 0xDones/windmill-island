import type { CSSProperties } from "react";
import type { Cloud } from "./clouds";

function CloudImage({ cloud, onGone }: { cloud: Cloud; onGone: (cloud: Cloud) => void }) {
  const style = {
    top: cloud.top,
    width: cloud.width,
    height: cloud.height,
    animationDuration: `${cloud.durationS}s`,
    animationDelay: `${cloud.delayS}s`,
    "--start-x": `${cloud.startX}px`,
    "--end-x": `${cloud.endX}px`,
    "--flip": cloud.flip,
  } as CSSProperties;
  return <img className="cloud" src={cloud.src} style={style} alt="" onAnimationEnd={() => onGone(cloud)} />;
}

export function CloudLayer({ clouds, onGone }: { clouds: Cloud[]; onGone: (cloud: Cloud) => void }) {
  return (
    <div className="clouds">
      {clouds.map((cloud) => (
        <CloudImage key={cloud.id} cloud={cloud} onGone={onGone} />
      ))}
    </div>
  );
}
