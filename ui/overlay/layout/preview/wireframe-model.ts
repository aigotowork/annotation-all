/** @aiPurpose Translate each supported layout kind into a compact, scalable wireframe scene. */
export type WireframePart = {
  shape: "box" | "line" | "circle" | "text" | "path";
  x: number; y: number; width: number; height: number;
  label?: string; path?: string; emphasis?: boolean;
};

/** @aiPurpose Own wireframe geometry independently from React rendering. @aiUsage Construct for a component kind and render parts within a 100-by-100 viewBox. */
export class WireframeScene {
  readonly parts: WireframePart[] = [];
  readonly kind: string;
  readonly width: number;
  readonly height: number;
  readonly text?: string;

  constructor(kind: string, width: number, height: number, text?: string) {
    this.kind = kind;
    this.width = width;
    this.height = height;
    this.text = text;
    this.compose();
  }

  private add(shape: WireframePart["shape"], x: number, y: number, width: number, height: number, label?: string, emphasis = false) {
    this.parts.push({ shape, x, y, width, height, label, emphasis });
  }

  private lines(x: number, y: number, width: number, count: number, spacing = 9) {
    for (let row = 0; row < count; row += 1) this.add("line", x, y + row * spacing, width * (row === count - 1 ? 0.68 : 1), 0);
  }

  private cells(columns: number, rows: number, top = 8, bottom = 92) {
    const cellWidth = 84 / columns;
    const cellHeight = (bottom - top) / rows;
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        this.add("box", 8 + column * cellWidth, top + row * cellHeight, cellWidth - 4, cellHeight - 4);
      }
    }
  }

  private compose() {
    switch (this.kind) {
      case "element": return;
      case "heading": case "text": case "codeBlock":
        if (this.text) this.add("text", 8, 22, 84, 16, this.text);
        this.lines(8, this.text ? 45 : 24, 80, this.kind === "heading" ? 1 : Math.max(2, Math.min(7, Math.floor(this.height / 24))));
        return;
      case "image": case "video": case "map": case "gallery": case "carousel":
        this.add("box", 6, 8, 88, 84);
        this.add("circle", 24, 24, 10, 10);
        this.parts.push({ shape: "path", x: 0, y: 0, width: 0, height: 0, path: "M10 82 38 46 56 66 71 40 90 82Z" });
        if (this.kind === "video") this.parts.push({ shape: "path", x: 0, y: 0, width: 0, height: 0, path: "M45 35 65 50 45 65Z", emphasis: true });
        if (this.kind === "gallery") this.cells(3, 1, 78, 100);
        return;
      case "button": case "badge": case "tag": case "chip": case "tooltip":
        this.add("box", 8, 20, 84, 60, undefined, true);
        this.add("text", 12, 54, 76, 12, this.text || (this.kind === "button" ? "Button" : this.kind));
        return;
      case "input": case "search": case "dropdown": case "datePicker":
        this.add("box", 5, 22, 90, 56);
        this.lines(15, 50, 48, 1);
        this.add(this.kind === "search" ? "circle" : "box", 78, 42, 10, 16);
        return;
      case "checkbox": case "radio": case "toggle": case "slider": case "progress": case "rating":
        this.lines(8, 50, 84, 1);
        if (this.kind === "rating") {
          for (let index = 0; index < 5; index += 1) this.add("circle", 10 + index * 17, 35, 10, 24, undefined, index < 3);
        } else this.add(this.kind === "checkbox" ? "box" : "circle", 14, 28, this.kind === "toggle" ? 34 : 16, 44, undefined, true);
        return;
      case "icon": case "logo": case "avatar": case "spinner":
        this.add("circle", 25, 15, 50, 70, undefined, true);
        if (this.kind === "avatar") {
          this.add("circle", 42, 27, 16, 22);
          this.add("box", 35, 55, 30, 18);
        }
        return;
      case "divider": this.lines(4, 50, 92, 1); return;
      case "grid": case "team": case "pricing": case "feature": case "productCard":
        this.cells(this.kind === "productCard" ? 1 : 3, this.kind === "grid" ? 2 : 1, 12, 90);
        this.lines(12, 32, 16, 3, 13);
        return;
      case "table": case "calendar":
        this.add("box", 4, 5, 92, 90);
        this.cells(this.kind === "calendar" ? 7 : 4, this.kind === "calendar" ? 5 : 4, 22, 94);
        this.lines(10, 13, 36, 1);
        return;
      case "list": case "timeline": case "accordion": case "faq":
        for (let row = 0; row < 4; row += 1) {
          this.add("circle", 8, 12 + row * 21, 6, 7);
          this.lines(22, 15 + row * 21, 66, 1);
        }
        return;
      case "navigation": case "header": case "footer": case "tabs": case "breadcrumb": case "pagination": case "stepper":
        this.add("box", 5, 25, 90, 50);
        for (let item = 0; item < 4; item += 1) this.add("line", 12 + item * 21, 50, 13, 0, undefined, item === 0);
        return;
      case "chart": case "stat":
        this.lines(8, 17, 35, 1);
        for (let bar = 0; bar < 6; bar += 1) {
          const height = 20 + (bar * 23 % 48);
          this.add("box", 10 + bar * 14, 90 - height, 9, height, undefined, bar === 4);
        }
        return;
      case "form": case "login": case "contact": case "fileUpload":
        this.lines(12, 12, 44, 1);
        for (let row = 0; row < 3; row += 1) this.add("box", 12, 25 + row * 19, 76, 13);
        this.add("box", 58, 84, 30, 9, undefined, true);
        return;
      case "hero": case "cta": case "banner":
        this.lines(12, 24, 68, 2, 12);
        this.lines(12, 56, 51, 2, 8);
        this.add("box", 12, 78, 27, 12, undefined, true);
        return;
      case "alert": case "toast": case "notification":
        this.add("box", 5, 15, 90, 70);
        this.add("circle", 12, 30, 12, 18);
        this.lines(32, 36, 53, 3, 13);
        return;
      case "sidebar": case "drawer":
        this.add("box", 5, 5, 90, 90);
        this.lines(14, 17, 62, 6, 12);
        return;
      case "profile": case "testimonial":
        this.add("circle", 10, 10, 20, 23);
        this.lines(40, 18, 45, 2, 9);
        this.lines(10, 50, 78, 4, 11);
        return;
      case "skeleton":
        this.add("circle", 8, 8, 18, 22);
        this.lines(34, 14, 53, 2, 11);
        this.add("box", 8, 46, 84, 46);
        return;
      case "modal": case "popover":
        this.add("box", 12, 8, 76, 84);
        this.lines(20, 22, 50, 1);
        this.lines(20, 42, 60, 2, 11);
        this.add("box", 58, 74, 22, 9, undefined, true);
        return;
      case "section":
        this.add("box", 5, 5, 90, 90);
        this.lines(13, 18, 45, 1);
        this.cells(2, 1, 35, 90);
        return;
      default:
        this.add("box", 5, 5, 90, 90);
        this.lines(13, 20, 52, 1);
        this.lines(13, 40, 72, 3, 12);
        this.add("box", 13, 78, 28, 10, undefined, true);
    }
  }
}
