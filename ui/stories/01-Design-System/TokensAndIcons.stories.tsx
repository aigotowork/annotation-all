import React from "react";
import type { ComponentType } from "react";
import * as Icons from "../../design-system/icons";
import "../fixtures/stories.css";

export default {
  title: "01-Design-System/Tokens & Icons",
  component: TokenSheet,
  args: { light: false },
  argTypes: { light: { control: "boolean", description: "Fixture sheet theme via data-theme. Does not change overlay darkMode props or persist a preference." } },
  parameters: { docs: { description: { component: `Read-only reference for semantic surfaces, ink, borders, accent/status colors, radius, elevation and canonical icons. These foundations explain the visual vocabulary used by the comparison board and overlays.

**Manual steps:** compare the dark and light stories, inspect each named swatch and scroll through the icon inventory. **Expected:** the same semantic names resolve under each sheet theme. **Boundary:** this is a token inventory, not a contrast certification. Production overlays select theme through their real theme props.` } } },
};
const colors = ["surface", "surface-elevated", "surface-subtle", "surface-hover", "surface-active", "ink", "ink-muted", "ink-subtle", "border", "border-strong", "accent", "accent-soft", "danger", "success"];

function TokenSheet({ light = false }: { light?: boolean }) {
  return <div className="story-sheet" data-theme={light ? "light" : "dark"}>
    <h1>Design tokens & icons</h1><p>Annotation All · {light ? "Light" : "Dark"} theme</p>
    <h2>Color, surfaces & borders</h2><div className="story-grid">{colors.map(token => <div className="story-tile" key={token}><div className="story-swatch" style={{ background: `var(--ba-${token})` }} /><code>--ba-{token}</code></div>)}</div>
    <h2>Radius & elevation</h2><div className="story-grid">{["sm", "md", "lg", "pill"].map(radius => <div className="story-tile" key={radius} style={{ borderRadius: `var(--ba-radius-${radius})` }}>radius-{radius}</div>)}{["sm", "md", "panel"].map(shadow => <div className="story-tile" key={shadow} style={{ boxShadow: `var(--ba-shadow-${shadow})` }}>shadow-{shadow}</div>)}</div>
    <h2>Icons</h2><div className="story-grid">{Object.entries(Icons).filter(([name]) => name.startsWith("Icon")).map(([name, Component]) => {
      const Icon = Component as ComponentType<{ size?: number }>;
      return <div className="story-tile" key={name}><Icon size={24} /><small>{name.replace("Icon", "")}</small></div>;
    })}</div>
  </div>;
}
export const DarkTokensAndIcons = { args: { light: false } };
export const LightTokens = { args: { light: true } };
