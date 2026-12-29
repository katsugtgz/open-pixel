import React from "react";
import { Composition } from "remotion";
import { SkyhavenArchipelagoTrailer } from "./SkyhavenComposition";

export const RemotionRoot: React.FC = () => (
  <Composition
    id="SkyhavenFloatingIsland"
    component={SkyhavenArchipelagoTrailer}
    durationInFrames={180}
    fps={30}
    width={1280}
    height={720}
    defaultProps={{ farmTitle: "Skyhaven Archipelago", day: 1, gold: 160, wood: 4, ore: 2 }}
  />
);
