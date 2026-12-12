/** Layout vocabulary shared by draft validation, placement and catalog views. */
class LayoutCatalog {
  #components = new Map();
  #groups = [];
  #containers = new Set();

  defineGroup(section, definitions) {
    const items = definitions.map(([type, label, width, height, container = false]) => {
      const component = { type, label, width, height };
      this.#components.set(type, component);
      if (container) this.#containers.add(type);
      return component;
    });
    this.#groups.push({ section, items });
    return this;
  }

  defineInternal(type, label, width, height, container = false) {
    this.#components.set(type, { type, label, width, height });
    if (container) this.#containers.add(type);
    return this;
  }

  get groups() { return this.#groups; }
  get components() { return Object.fromEntries(this.#components); }
  get sizes() {
    return Object.fromEntries([...this.#components].map(([kind, { width, height }]) => [kind, { width, height }]));
  }
  get containers() { return new Set(this.#containers); }
}

// Each entry owns its identifier, display label, initial bounds and nesting rule.
const catalog = new LayoutCatalog()
  .defineGroup("Layout", [
    ["navigation", "Navigation", 800, 56, true],
    ["header", "Header", 800, 80, true],
    ["hero", "Hero", 800, 320, true],
    ["section", "Section", 800, 400, true],
    ["sidebar", "Sidebar", 240, 400, true],
    ["footer", "Footer", 800, 160, true],
    ["modal", "Modal", 480, 300, true],
    ["banner", "Banner", 800, 48],
    ["drawer", "Drawer", 320, 400],
    ["popover", "Popover", 240, 160],
    ["divider", "Divider", 600, 1],
  ])
  .defineGroup("Content", [
    ["card", "Card", 280, 240, true],
    ["text", "Text", 400, 120],
    ["image", "Image", 320, 200],
    ["video", "Video", 480, 270],
    ["table", "Table", 560, 220],
    ["grid", "Grid", 600, 300, true],
    ["list", "List", 300, 180, true],
    ["chart", "Chart", 400, 240],
    ["codeBlock", "Code Block", 480, 200],
    ["map", "Map", 480, 300],
    ["timeline", "Timeline", 360, 320],
    ["calendar", "Calendar", 300, 300],
    ["accordion", "Accordion", 400, 200],
    ["carousel", "Carousel", 600, 300],
    ["logo", "Logo", 120, 40],
    ["faq", "FAQ", 560, 320],
    ["gallery", "Gallery", 560, 360],
  ])
  .defineGroup("Controls", [
    ["button", "Button", 140, 40],
    ["input", "Input", 280, 56],
    ["search", "Search", 320, 44],
    ["form", "Form", 360, 320],
    ["tabs", "Tabs", 480, 240],
    ["dropdown", "Dropdown", 200, 200],
    ["toggle", "Toggle", 44, 24],
    ["stepper", "Stepper", 480, 48],
    ["rating", "Rating", 160, 28],
    ["fileUpload", "File Upload", 360, 180],
    ["checkbox", "Checkbox", 20, 20],
    ["radio", "Radio", 20, 20],
    ["slider", "Slider", 240, 32],
    ["datePicker", "Date Picker", 300, 320],
  ])
  .defineGroup("Elements", [
    ["avatar", "Avatar", 48, 48],
    ["badge", "Badge", 80, 28],
    ["tag", "Tag", 72, 28],
    ["breadcrumb", "Breadcrumb", 300, 24],
    ["pagination", "Pagination", 300, 36],
    ["progress", "Progress", 240, 8],
    ["alert", "Alert", 400, 56],
    ["toast", "Toast", 320, 64],
    ["notification", "Notification", 360, 72],
    ["tooltip", "Tooltip", 180, 40],
    ["stat", "Stat", 200, 120],
    ["skeleton", "Skeleton", 320, 120],
    ["chip", "Chip", 96, 32],
    ["icon", "Icon", 24, 24],
    ["spinner", "Spinner", 32, 32],
  ])
  .defineGroup("Blocks", [
    ["pricing", "Pricing", 300, 360],
    ["testimonial", "Testimonial", 360, 200],
    ["cta", "CTA", 600, 160],
    ["productCard", "Product Card", 280, 360],
    ["profile", "Profile", 280, 200],
    ["feature", "Feature", 360, 200],
    ["team", "Team", 560, 280],
    ["login", "Login", 360, 360],
    ["contact", "Contact", 400, 320],
  ])
  .defineInternal("heading", "Heading", 400, 56)
  .defineInternal("element", "Page Element", 300, 160, true);

export const COMPONENT_REGISTRY = catalog.groups;
export const COMPONENT_MAP = catalog.components;
export const DEFAULT_SIZES = catalog.sizes;
export const LAYOUT_CATEGORIES = COMPONENT_REGISTRY.map(group => group.section);
export const LAYOUT_COMPONENT_KINDS = new Set(Object.keys(COMPONENT_MAP).filter(kind => kind !== "element"));
export const LAYOUT_CONTAINER_KINDS = catalog.containers;
