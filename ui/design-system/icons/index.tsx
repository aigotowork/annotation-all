/** @aiPurpose Provide a consistent Lucide stroke vocabulary and stateful action glyphs. */
import {
  Brush, Camera, Check, ChevronLeft, ChevronRight, CircleAlert, CircleCheck,
  CircleQuestionMark, Copy, Ellipsis, Eye, EyeOff, Grid2X2, Info, Library, ListPlus,
  ListTree, MessageSquareMore, Moon, MousePointer2, PanelsTopLeft, Pause, Pencil, Play,
  Plus, Rabbit, Save, Scan, Send, Settings, Sun, Trash2, TriangleAlert, Undo2,
  X,
} from "lucide-react";
import type { CSSProperties, SVGProps } from "react";
import { useEnsureStyles } from "../styles/install";
import styles, { css } from "./icons.module.scss";

const glyphs = {
  close: X,
  plus: Plus,
  check: Check,
  list: ListTree,
  help: CircleQuestionMark,
  copy: Copy,
  send: Send,
  eye: Eye,
  eyeClosed: EyeOff,
  pause: Pause,
  play: Play,
  gear: Settings,
  trash: Trash2,
  chat: MessageSquareMore,
  circleCheck: CircleCheck,
  sun: Sun,
  moon: Moon,
  edit: Pencil,
  left: ChevronLeft,
  right: ChevronRight,
  layout: PanelsTopLeft,
  more: Ellipsis,
  select: MousePointer2,
  info: Info,
  alert: TriangleAlert,
  alertCircle: CircleAlert,
  capture: Scan,
  camera: Camera,
  save: Save,
  bunny: Rabbit,
  library: Library,
  brush: Brush,
  wireframe: Grid2X2,
  undo: Undo2,
  launcher: ListPlus,
} as const;
type GlyphName = keyof typeof glyphs;
type IconProps = { size?: number; style?: CSSProperties };

function Glyph({ name, size = 16, ...props }: IconProps & { name: GlyphName } & SVGProps<SVGSVGElement>) {
  const Symbol = glyphs[name];
  return <Symbol {...props} size={size} aria-hidden="true" />;
}
function icon(name: GlyphName, size = 16) {
  return function Icon(props: IconProps) { return <Glyph name={name} size={size} {...props} />; };
}

export const IconLibrary = icon("library");
export const IconBrush = icon("brush");
export const IconWireframe = icon("wireframe");
export const IconUndoStroke = icon("undo");
export const IconLauncher = icon("launcher", 24);
export const IconRegionCapture = icon("capture", 24);
export const IconCameraCapture = icon("camera", 24);
export const IconFinishSave = icon("save", 24);
export const IconClose = icon("close");
export const IconPlus = icon("plus");
export const IconCheck = icon("check");
export const IconCheckSmall = icon("check", 14);
export const IconCheckSmallAnimated = icon("check", 14);
export const IconListSparkle = icon("list", 24);
export const IconHelp = ({ name: _name, ...props }: IconProps & SVGProps<SVGSVGElement>) => <Glyph name="help" size={20} {...props} />;
export const IconCopyAlt = icon("copy");
export const IconEye = icon("eye");
export const IconEyeAlt = icon("eye", 24);
export const IconEyeClosed = icon("eyeClosed", 24);
export const IconEyeMinus = icon("eyeClosed");
export const IconGear = icon("gear");
export const IconPauseAlt = icon("pause");
export const IconPause = icon("pause", 24);
export const IconPlayAlt = icon("play");
export const IconTrashAlt = icon("trash");
export const IconChatEllipsis = icon("chat");
export const IconCheckmark = icon("check");
export const IconCheckmarkLarge = icon("check");
export const IconCheckmarkCircle = icon("circleCheck", 24);
export const IconXmark = icon("close");
export const IconXmarkLarge = icon("close", 24);
export const IconSun = icon("sun");
export const IconMoon = icon("moon");
export const IconEdit = icon("edit");
export const IconTrash = icon("trash", 24);
export const IconChevronLeft = icon("left");
export const IconChevronRight = icon("right");
export const IconLayout = icon("layout", 24);
export const IconMoreHorizontal = icon("more");
export const IconSelectPointer = icon("select", 20);
export const IconInfo = icon("info");
export const IconAlertTriangle = icon("alert");
export const IconAlertCircle = icon("alertCircle");

function StatefulGlyph({ from, to, active, size = 24, tint, busy = false }: { from: GlyphName; to: GlyphName; active: boolean; size?: number; tint?: string; busy?: boolean }) {
  const ref = useEnsureStyles("icons", css);
  return <span ref={ref} className={styles.transition} data-active={active} data-busy={busy} style={{ width: size, height: size, color: tint }} aria-hidden="true">
    <span className={styles.initial}><Glyph name={from} size={size} /></span>
    <span className={styles.result}><Glyph name={to} size={size} /></span>
  </span>;
}

/** @aiPurpose Show copy acknowledgement in place. @aiUsage Set copied after the clipboard operation succeeds. */
export const IconCopyAnimated = ({ copied = false, size = 24, tint }: { copied?: boolean; size?: number; tint?: string }) => <StatefulGlyph from="copy" to="check" active={copied} size={size} tint={tint} />;
/** @aiPurpose Show delivery progress and outcome. @aiUsage Supply the actual send operation state. */
export const IconSendArrow = ({ state = "idle", size = 24 }: { state?: "idle" | "sending" | "sent" | "failed"; size?: number }) => <StatefulGlyph from={state === "failed" ? "alertCircle" : "send"} to="check" active={state === "sent"} busy={state === "sending"} size={size} />;
export const IconSendAnimated = ({ sent = false, size = 24 }: { sent?: boolean; size?: number }) => <StatefulGlyph from="send" to="check" active={sent} size={size} />;
export const IconEyeAnimated = ({ isOpen = true, size = 24 }: { isOpen?: boolean; size?: number }) => <StatefulGlyph from="eyeClosed" to="eye" active={isOpen} size={size} />;
export const IconPausePlayAnimated = ({ isPaused = false, size = 24 }: { isPaused?: boolean; size?: number }) => <StatefulGlyph from="pause" to="play" active={isPaused} size={size} />;
export const AnimatedBunny = ({ size = 20, color = "currentColor" }: { size?: number; color?: string }) => <Glyph name="bunny" size={size} style={{ color }} />;
