/**
 * Building DOM by hand: chat sites enforce Trusted Types (Gemini does), so Stand-In never writes
 * HTML as a string. Every element it shows is made here, its text set as text.
 */

/** Attributes and listeners for a new element. */
export interface ElementOptions {
  readonly className?: string;
  readonly text?: string;
  readonly attributes?: Readonly<Record<string, string>>;
  readonly onClick?: (event: MouseEvent) => void;
}

/** Make an element with its class, text, attributes and click listener, and its children. */
export function makeElement<TagName extends keyof HTMLElementTagNameMap>(
  document: Document,
  tagName: TagName,
  options: ElementOptions = {},
  children: ReadonlyArray<Node | string> = [],
): HTMLElementTagNameMap[TagName] {
  const element = document.createElement(tagName);
  if (options.className) {
    element.className = options.className;
  }
  if (options.text !== undefined) {
    element.textContent = options.text;
  }
  for (const [name, value] of Object.entries(options.attributes ?? {})) {
    element.setAttribute(name, value);
  }
  if (options.onClick) {
    const onClick = options.onClick;
    (element as HTMLElement).addEventListener("click", onClick);
    // A press inside the panel must not take focus from the chat's box, whose caret is where the
    // text goes.
    element.addEventListener("mousedown", (event) => event.preventDefault());
  }
  for (const child of children) {
    element.append(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return element;
}

/** The family's icon, drawn small: the plum tile, the white speech bubble, the lilac mask. */
export function makeIcon(document: Document, sizePixels: number): SVGSVGElement {
  const namespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(namespace, "svg");
  svg.setAttribute("viewBox", "16 16 96 96");
  svg.setAttribute("width", String(sizePixels));
  svg.setAttribute("height", String(sizePixels));
  svg.setAttribute("aria-hidden", "true");
  const shapes: Array<[string, Record<string, string>]> = [
    ["rect", { x: "16", y: "16", width: "96", height: "96", rx: "22", fill: "#5b2a6e" }],
    [
      "path",
      {
        d: "M36 38h56a8 8 0 0 1 8 8v28a8 8 0 0 1-8 8H58l-14 12v-12h-8a8 8 0 0 1-8-8V46a8 8 0 0 1 8-8z",
        fill: "#ffffff",
      },
    ],
    ["rect", { x: "40", y: "50", width: "32", height: "10", rx: "5", fill: "#c9a3e6" }],
    ["rect", { x: "40", y: "65", width: "44", height: "6", rx: "3", fill: "#5b2a6e" }],
  ];
  for (const [tagName, attributes] of shapes) {
    const shape = document.createElementNS(namespace, tagName);
    for (const [name, value] of Object.entries(attributes)) {
      shape.setAttribute(name, value);
    }
    svg.append(shape);
  }
  return svg;
}
