// INFINITIX CAMERA: the thinking behind the camera wall.  Pure functions (tests/js/nvr.test.mjs).
export const LAYOUTS = [1, 4, 8, 16];
export const KINDS = ["person", "motion", "object"];
/** Labels with a word of their own; any other label is shown as the server calls it. */
export const LABELS = ["person", "car", "dog", "cat", "truck", "motorcycle", "bicycle", "bus", "bird", "package", "face", "license_plate"];
export const labelName = (t, l) => (LABELS.includes(l) ? t(`nv_l_${l}`) : String(l || "").replace(/_/g, " "));

/** The cameras in this person's order; a camera that is new comes last, one that is gone is left out. */
export function ordered(cams, order = []) {
  const by = new Map(cams.map((c) => [c.id, c]));
  return [...order.filter((id) => by.has(id)), ...cams.map((c) => c.id).filter((id) => !order.includes(id))].map((id) => by.get(id));
}
/** Two cameras change places. */
export function swapped(ids, a, b) {
  const i = ids.indexOf(a), j = ids.indexOf(b), out = [...ids];
  if (i >= 0 && j >= 0) [out[i], out[j]] = [out[j], out[i]];
  return out;
}
export const pages = (count, n) => Math.max(1, Math.ceil(count / n));
export const pageOf = (list, n, page) => list.slice(page * n, page * n + n);
/** How many pictures may be live at once.  A phone decodes few videos well; the rest show a picture that is renewed. */
export const liveLimit = (phone) => (phone ? 6 : 16);
/** What to call the light around a picture: a name when it is known, else what was seen. */
export function lightText(t, light) {
  if (!light) return "";
  if (light.kind === "motion") return t("nv_motion");
  return light.name || labelName(t, light.label);
}
/** From five seconds before the event until a little after it (half an hour at most is asked for at once). */
export function clipOf(e, now = Date.now() / 1000) {
  const start = e.start - 5, end = Math.min(e.end ? e.end + 5 : now, start + 600);
  return { camera: e.camera, start, end: Math.max(end, start + 10) };
}
export const title = (t, e) => e.name || (e.label === "person" ? t("nv_unknown") : labelName(t, e.label));
