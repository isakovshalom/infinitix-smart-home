// "Add to the secretary" by voice (0.47.0): a spoken reminder, task or appointment becomes a secretary item.  Rule based and local,
// the same parser as the secretary's own "smart add" box (secretary_parse.js); nothing is sent to an AI.  Hebrew phrasing only.
// It only runs on sentences that clearly ask for a reminder / task / appointment; everything else goes on to the conversation agent.

import { normalize } from "./shoptext.js";
import { parseRequest } from "./secretary_parse.js";
import { nowIn } from "./secretary_logic.js";

const BLANK = { date: "", time: "", end: "", repeat: "none", lead: 0, scope: "family", audience: [], assignee: "", place: "", note: "", status: "open" };
const REMIND = /(?:^|\s)(?:תזכיר|תזכירי|תזכורת|להזכיר)(?:\s+לי)?(?=\s|$)/;
const TASK = /(?:^|\s)(?:משימה|משימות|למזכירה|במזכירה|לרשימת המשימות|לרשימת משימות)(?=\s|$)/;
const EVENT = /(?:^|\s)(?:פגישה|תור|אירוע|ליומן|ביומן)(?=\s|$)/;
const VERB = /^(?:תקבע|תקבעי|קבע|קבעי|תוסיף|תוסיפי|הוסף|הוסיפי|תרשום|תרשמי|רשום|רשמי|תכתוב|תכתבי|כתוב|כתבי|תפתח|תפתחי|פתח|פתחי|תיצור|תיצרי|צור|צרי)(?:\s+לי)?\s+/;
const FILLER = /(?:^|\s)(?:למזכירה|במזכירה|לרשימת המשימות|לרשימת משימות|למשימות|ליומן|ביומן)(?=\s|$)/g;

/** {kind, text} when the sentence is a request for the secretary, else null.  `text` is in the form secretary_parse understands. */
export function secretaryVoiceIntent(text, names = []) {
  let s = normalize(text);
  for (const n of names.map(normalize).filter(Boolean).sort((a, b) => b.length - a.length)) if (s.startsWith(n + " ")) { s = s.slice(n.length).trim(); break; }
  if (REMIND.test(s)) return { kind: "remind", text: `תזכורת: ${s.replace(REMIND, " ").replace(/\s+/g, " ").trim()}` };
  const task = TASK.test(s), event = !task && EVENT.test(s);
  if (!task && !event) return null;
  if (!VERB.test(s) && !/^(?:משימה|פגישה|תור|אירוע)\s/.test(s)) return null; // a question about tasks is not an order to add one
  let body = s.replace(VERB, "").replace(FILLER, " ").replace(/^(?:משימה|משימות)\s+/, "").replace(/^(?:שהיא|ש)\s+/, "").replace(/\s+/g, " ").trim();
  if (event) body = body.replace(/^(?:אירוע)\s+/, "");
  return { kind: task ? "task" : "event", text: `${task ? "משימה" : "אירוע"}: ${body}` };
}

const KIND_WORD = { task: "vv_sec_k_task", event: "vv_sec_k_event", remind: "vv_sec_k_remind" };

/** Returns null when the sentence is not for the secretary, else {ok, reply}.  A request id makes a retried request safe. */
export async function voiceSecretary(app, text, reqId, names = []) {
  const { t } = app, intent = secretaryVoiceIntent(text, names);
  if (!intent) return null;
  const today = nowIn(app._hass?.config?.time_zone || "Asia/Jerusalem").date;
  const drafts = parseRequest(intent.text, today).filter((d) => d.type === "item");
  if (!drafts.length) return { ok: false, reply: t("vv_sec_none") };
  const claim = await app.callWS({ type: "infinitix/voice/claim", key: `sec:${reqId}` });
  if (!claim.first) return { ok: true, reply: t("vv_sec_dup") };
  const saved = [], failed = [];
  for (const d of drafts) {
    const kind = intent.kind === "remind" ? "task" : d.kind;
    try { await app.callWS({ type: "infinitix/secretary/save", item: { ...BLANK, kind, title: d.title, date: d.date, time: d.time, lead: d.lead } }); saved.push(d); }
    catch { failed.push(d); }
  }
  if (!saved.length) return { ok: false, reply: t("vv_sec_fail") };
  const d = saved[0], when = [d.date && d.date === today ? t("vv_sec_today") : d.date, d.time].filter(Boolean).join(" ");
  const reply = t("vv_sec_done", { k: t(KIND_WORD[intent.kind]), x: saved.map((x) => x.title).join(", ") }) + (when ? ` ${t("vv_sec_when", { w: when })}` : "") + (failed.length ? ` ${t("vv_sec_partial", { n: failed.length })}` : "");
  return { ok: !failed.length, reply };
}
