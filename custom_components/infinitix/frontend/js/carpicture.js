// INFINITIX CAR: which picture belongs to which car.  Order: a picture uploaded for this car, a supplied picture of the model and colour,
// else our own drawing of the body type in the colour of the car, on the same stage.  A car is never shown with another model's picture.
import { esc } from "./util.js";

const file = (n) => new URL(`../brand/car/${n}`, import.meta.url).href;
/** Supplied pictures.  To add a model: front-<key>.webp and top-<key>.webp (the car alone, transparent) and one line here. */
export const PICTURES = [
  { make: "chery", model: /^tiggo 8\b/i, colors: ["white", "silver"] },   // its four hero pictures carry their own background
  { make: "byd", model: /^seal u( ev)?$/i, colors: ["silver", "white", "gray"], front: "byd-seal-u" },
  { make: "tesla", model: /^model y\b/i, colors: ["white"], front: "tesla-model-y" },
];
const BODY = { hatch: /dolphin|atto 1/i, sedan: /model [3s]\b|^seal(?! u)\b|\bhan\b|qin|arrizo/i };
export const bodyOf = (model) => Object.keys(BODY).find((k) => BODY[k].test(model.trim())) || "suv";
export const pictureOf = (car) => PICTURES.find((p) => p.make === car.make && p.model.test(car.model.trim()) && p.colors.includes(car.color));

const PAINT = { white: ["#ffffff", "#cfd7e0"], silver: ["#dfe5eb", "#9ba6b2"], gray: ["#929ca8", "#545e6a"], black: ["#4a525d", "#14181e"], blue: ["#4f86d6", "#1b3f7d"], red: ["#dd4650", "#861820"], green: ["#5f9a80", "#264c3c"], other: ["#b4c3d2", "#6d8094"] };
const wells = (a, b) => `H${b + 31}A31 31 0 0 0 ${b - 31} 114H${a + 31}A31 31 0 0 0 ${a - 31} 114`;
const SHAPES = {
  suv: { w: [96, 304], body: "M28 110C23 98 24 82 29 71C33 62 41 57 52 55L73 30C80 22 92 18 112 17L212 16C234 16 248 21 263 33L289 54C324 57 353 62 367 72C376 79 378 94 375 107L371 114", end: "H36Z", glass: "M67 54L85 32C89 28 97 26 109 25.500L209 24.500C227 24.500 239 28 251 37L273 54Z", posts: [122, 190], belt: "M34 70C120 62 250 62 366 78", rail: "M92 17C130 11 190 11 226 15" },
  sedan: { w: [92, 306], body: "M22 108C18 95 20 82 29 75C46 67 68 63 90 60C112 41 136 29 172 27C214 25 242 35 270 57C312 60 351 66 368 78C377 86 379 97 376 107L371 114", end: "H32Z", glass: "M106 58C125 43 147 35 173 34C209 33 233 41 255 57Z", posts: [184], belt: "M30 78C130 68 260 66 366 82", rail: "" },
  hatch: { w: [112, 288], body: "M54 110C49 97 49 82 55 70L74 38C81 28 95 23 120 22L198 22C224 23 240 31 259 53C296 57 325 62 338 74C346 83 347 97 344 107L340 114", end: "H62Z", glass: "M76 54L88 38C94 32 104 30 122 29.500L196 29.500C216 30 230 37 244 54Z", posts: [128, 188], belt: "M58 72C130 64 240 64 336 80", rail: "" },
};
const wheel = (x) => `<g transform="translate(${x} 114)"><circle r="26" fill="#14191f"/><circle r="18.500" fill="#c3ccd5"/><circle r="18.500" fill="none" stroke="#7d8894" stroke-width="1.500"/>${[0, 72, 144, 216, 288].map((a) => `<path d="M-3.500-17.500 0-5 3.500-17.500M-9-15-3-5" transform="rotate(${a})" fill="#2a323b" stroke="#2a323b" stroke-width="2.500" stroke-linejoin="round"/>`).join("")}<circle r="4" fill="#5d6874"/></g>`;

export function drawing(car, dark) {
  const s = SHAPES[bodyOf(car.model)], [hi, lo] = PAINT[car.color] || PAINT.other, d = `${s.body}${wells(...s.w)}${s.end}`, front = bodyOf(car.model) === "hatch" ? 338 : 370, rear = bodyOf(car.model) === "hatch" ? 52 : 26;
  return `<svg viewBox="0 0 400 160" role="img" aria-label="${esc(car.name)}"><defs>
    <linearGradient id="cp-b" x2="0" y2="1"><stop stop-color="${hi}"/><stop offset=".52" stop-color="${hi}"/><stop offset=".62" stop-color="${lo}"/><stop offset="1" stop-color="${lo}"/></linearGradient>
    <linearGradient id="cp-g" x2=".7" y2="1"><stop stop-color="#6e8aa3"/><stop offset=".45" stop-color="#1c2833"/><stop offset="1" stop-color="#0c1218"/></linearGradient>
    <radialGradient id="cp-s"><stop stop-color="#000" stop-opacity=".5"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient><radialGradient id="cp-l"><stop stop-color="#12a4ff" stop-opacity=".5"/><stop offset="1" stop-color="#12a4ff" stop-opacity="0"/></radialGradient></defs>
    ${dark ? '<ellipse cx="200" cy="128" rx="198" ry="30" fill="url(#cp-l)"/>' : ""}<ellipse cx="200" cy="140" rx="185" ry="10" fill="url(#cp-s)"/>
    ${s.w.map((x) => `<circle cx="${x}" cy="114" r="31" fill="#0b0e12"/>`).join("")}<path d="${d}" fill="url(#cp-b)" stroke="${dark ? "#ffffff44" : "#00000033"}" stroke-width="1"/>
    ${s.rail ? `<path d="${s.rail}" fill="none" stroke="#2a323b" stroke-width="2.500"/>` : ""}<path d="${s.glass}" fill="url(#cp-g)"/>${s.posts.map((x) => `<path d="M${x} 22v36" stroke="#0a0e12" stroke-width="5"/><path d="M${x} 58v44" stroke="#00000040"/>`).join("")}
    <path d="${s.belt}" fill="none" stroke="#ffffff66" stroke-width="1.500"/><path d="M${s.w[0] + 36} 108H${s.w[1] - 36}" stroke="#1a2027" stroke-width="7" stroke-linecap="round"/>${s.posts.map((x) => `<rect x="${x + 8}" y="69" width="15" height="3" rx="1.500" fill="#00000055"/>`).join("")}
    <path d="M${front} 75c-13-5-23-6-34-6 4 7 17 11 35 12z" fill="${dark ? "#e8f7ff" : "#f4fbff"}" stroke="#5d6874" stroke-width=".8"/><path d="M${rear + 3} 74c7-3 14-5 22-5l-4 9-19 5z" fill="#d3222c"/>${wheel(s.w[0])}${wheel(s.w[1])}</svg>`;
}
/** `photo` is ready markup of an uploaded picture. */
export function pictureHTML(car, { dark, wide, photo }) {
  if (photo) return `<div class="cpic up">${photo}</div>`;
  const p = pictureOf(car);
  if (p?.front) return `<div class="cpic cut"><img src="${file(`front-${p.front}.webp`)}" alt="${esc(car.name)}" draggable="false"></div>`;
  if (p) return `<div class="cpic"><img src="${file(`hero-${wide ? "tablet" : "phone"}-${dark ? "dark" : "light"}.webp`)}" alt="${esc(car.name)}" draggable="false"></div>`;
  return `<div class="cpic draw">${drawing(car, dark)}</div>`;
}
export const topOf = (car) => file(`top-${pictureOf(car)?.front || "white"}.webp`);
