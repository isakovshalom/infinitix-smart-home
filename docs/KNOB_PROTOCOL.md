# INFINITIX Knob protocol, version 1

The knob opens a web socket to `ws://<home assistant>/api/infinitix/knob`. No `Origin` header. Addresses outside the home get 404.
Text frames are JSON and only open the conversation; binary frames are encrypted JSON. `mac(k, x)` is HMAC-SHA256, `||` joins bytes,
`id` is 12 hex digits (the knob's MAC address, used as ASCII).

## Pairing

1. Knob: `{"v":1,"op":"pair","id","name","model","commit"}`, commit = SHA256(`infinitix-knob commit` || Pk || Nk), hex. Pk is a fresh X25519 key, Nk 16 random bytes.
2. System: `{"pk","nonce"}` (Ps, Ns), hex. Or `{"error"}`: `off` (the technician's switch), `busy`, `full`, `version`.
3. Knob: `{"pk","nonce"}`.
4. Both: transcript T = SHA256(`infinitix-knob pair 1` || id || Pk || Ps || Nk || Ns), key = mac(T, `key` || shared), digits = first 4 bytes of mac(T, `code` || shared), big endian, modulo 1000000, six digits.
5. From here encrypted. System: `{"t":"hello"}`. Both show the digits. The administrator approves in INFINITIX; the person at the knob taps, and the knob sends `{"t":"confirm"}` (or `refuse`).
6. System, after both: `{"t":"paired"}` or `{"t":"refused"}`. The knob stores the key and closes. Limit: 3 minutes.

## Link

1. Knob: `{"v":1,"op":"link","id","sw","nonce"}`. System: `{"nonce"}` or `{"error":"unknown"|"off"|"busy"}`.
2. Encrypted, knob: `{"t":"hello"}`. System: `items`.

## Encryption

AES-256-GCM, no additional data, 16 byte tag after the text. Key up = mac(key, `infinitix-knob up` || Nk || Ns), down = mac(key, `infinitix-knob down` || Nk || Ns).
The nonce is a 12 byte big-endian counter from 0, per direction. A message that does not open ends the connection. At most 4096 bytes from the knob.

## Messages

| From | Message |
|---|---|
| system | `{"t":"items","name","items":[item]}` after connecting and after every change of the list |
| system | `{"t":"state","item":item}` |
| knob | `{"t":"do","e","a","v"}`: `on`, `off`, `level` (light, cover), `open`, `close`, `stop` (cover) |
| knob | `{"t":"catalog","from":n}` → `{"t":"catalog","from","total","items":[{"e","k","n","r"}]}`; from 0 also `blocked`, `blocked_n`, `untyped`, `chosen` |
| knob | `{"t":"choose","items":[e],"name"}` → `{"t":"chosen","ok"}`, then `items`. At most 12 |

item: `e` entity, `k` light / switch / cover, `n` name, `a` available, `on` (a cover: moving), `v` percent or -1, `r` can be set to a percentage.

Never listed and never moved, checked on every command: gates, garage doors, doors, locks, alarms, switches and covers whose name, entity or device says so, groups that contain one, and covers without a type unless the technician marked them.
