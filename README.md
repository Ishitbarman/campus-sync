# CampusSync

Reliable file upload over a lossy campus network, using **Go-Back-N** and **Selective Repeat** over real UDP sockets.

A faculty member uploads a file to the department server over poor Wi-Fi. The file is split into frames, sent with an
ARQ protocol, rebuilt at the server, checked with SHA-256, stored, and used (attendance sheet or video playback).

## What is real and what is emulated

```
browser --HTTP (localhost)--> sender agent --UDP--> lossy link --UDP--> department server
```

- **Browser to sender agent** is plain HTTP on localhost. No ARQ happens on that leg.
- **Sender agent to department server** is the real UDP part: separate `dgram` sockets for sender, link and receiver.
- **The lossy link is emulated in software** (like Linux `tc netem`): a UDP relay that adds delay and drops packets.
  This is what makes the demo repeatable.
- All of it runs in one Node process on one machine, bound to `127.0.0.1`. It is a demonstration, not a deployment:
  there is no login or encryption.

## Run it

Needs Node 22 or newer. Works offline once dependencies are installed.

```powershell
npm install
npm run build
npm start          # http://localhost:4000
```

```powershell
npm run dev        # server + client with reload, open http://localhost:5173
npm test
npm run cli -- send samples/attendance_10_frames.csv --protocol gbn --lose 3
npm run cli -- send samples/attendance_10_frames.csv --protocol sr --lose 5
npm run cli -- compare samples/lecture_demo.mp4 --seed 4
npm run samples    # regenerate the sample files (the video needs ffmpeg)
npm run screens    # screenshots; needs `npm start` running and Google Chrome installed
```

## Protocol rules

Sequence numbers are unbounded integers from 1. Default window 4, one-way delay 100 ms, timeout 800 ms.

| | Go-Back-N | Selective Repeat |
|---|---|---|
| Timers | one, for the oldest unacked frame; restarted when `base` moves | one per frame |
| On timeout | resend `base` to `next-1` | resend only the expired frame |
| Receiver | accepts only the expected frame, discards the rest | buffers any frame inside its window |
| ACK | cumulative (last in-order frame; none before frame 1) | every frame on its own |
| Duplicate ACK | ignored by the sender | ignored by the sender |

Before the data, a `MANIFEST {name, size, frames, sha256, kind}` is sent (up to 5 tries, 1 s apart). It is not counted
as a data frame and the link never drops it. A transfer is abandoned after 40 timeouts in a row with no progress.

**Framing.** `demo10` with a file of at most 300 KB (307200 bytes) uses frames of `ceil(size/10)` bytes, which is 10
frames for any file of 91 bytes or more. Otherwise frames are 16 KB. Maximum upload 5 MB. One transfer runs at a time;
others are queued.

**Loss.** *Targeted:* `loseData` / `loseAcks` drop the listed frame or ACK on its first transmission only.
*Random:* a SHA-256 hash of `(seed, packetType, seq, attemptNumber)` decides each drop, so both protocols get the same
fate for the same attempt.

**Counting.** `bytesOnWire` is the UDP payload of every DATA and ACK packet sent, including dropped ones (not the
MANIFEST, not UDP/IP headers). `retransmittedBytes` counts resent DATA packets the same way. Because of base64 and JSON,
efficiency is about 74% for large frames even with no loss, and much lower for tiny frames.
`efficiencyPercent = fileSize / bytesOnWire * 100`. The dashboard's "bytes that never needed resending" is the file
bytes in frames that got through on their first transmission.

## Expected results (10 frames, window 4)

| Scenario | Retransmissions | Transmissions | Timeouts |
|---|---|---|---|
| Either protocol, no loss | 0 | 10 | 0 |
| **Q7** Go-Back-N, frame 3 lost | 4 (frames 3,4,5,6) | 14 | 1 |
| **Q8** Selective Repeat, frame 5 lost | 1 (frame 5; 6,7,8 buffered) | 11 | 1 |
| Go-Back-N, frame 5 lost | 4 | 14 | 1 |
| Selective Repeat, frame 3 lost | 1 | 11 | 1 |

**Selective Repeat is not always ahead.** When only ACKs are lost, a later cumulative ACK can cover for them in
Go-Back-N, while Selective Repeat must resend the frame. Under random loss, some seeds show this (for example seed 3
on the 13-frame test file). It can also take longer when the same frame is lost twice.

## Event schema

The UI depends on it.

```
{ id, t, actor: "sender"|"link"|"receiver",
  kind: "SEND"|"RETX"|"DATA_RECV"|"DROP"|"DISCARD"|"BUFFER"|"DELIVER"|"ACK_SEND"|"ACK_RECV"|"TIMEOUT"|"WINDOW",
  seq: number|null, pkt?: "DATA"|"ACK", base?, next?, note }
```

`t` is milliseconds since the transfer started. At most 5000 events are kept per transfer; summary counts stay exact.

## API

| Route | Purpose |
|---|---|
| `POST /api/transfers` | multipart `file` plus `kind, protocol, mode, windowSize, delayMs, timeoutMs, lossPercent, seed, loseData, loseAcks` |
| `GET /api/transfers/:id/stream` | SSE: `event`, `queue`, `failed`, `summary` |
| `GET /api/transfers/:id`, `GET /api/transfers` | one trace; history, newest first |
| `GET /api/files/:id` | rebuilt file, with Range support; only if the checksum passed |
| `GET /api/attendance/:id` | rows and statistics parsed from the received CSV |
| `POST /api/compare` | `sampleId` or `file`, plus `losses, seed, windowSize, mode, runId`; returns the table |
| `GET /api/compare/:runId/stream` | SSE progress; open it first, then POST with the same `runId` |
| `GET /api/presets`, `GET /api/samples/:id` | presets; the two sample files |

`timeoutMs` must be at least `2 * delayMs + 50`. Files and history are kept in `server/storage/` (gitignored).

## Layout

```
server/src/   link.js sender.js receiver.js protocols/{gbn,sr}.js session.js transfer.js app.js cli.js
server/test/  protocol.test.js app.test.js
client/src/   pages/ components/ (markup)  lib/ hooks/ (logic)  styles.css (all styling)
```
