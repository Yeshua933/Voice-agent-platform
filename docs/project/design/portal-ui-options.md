---
aliases: [portal mockups, call tracker UI, portal wireframes, call tracker layout, UI options]
status: plan
reviewed: 2026-12-02
---

# Voice agent call portal — UI layout options

**One-line:** Layout options for the multi-tenant call tracker, the workflow they support, and the chosen layout with call cost, tool calls and score.

**Up:** [Call portal plan](../technical/architecture/transcript-portal.md). That note owns the architecture, data model and build order; this one covers only screens. How cost, tools and score are measured: [Call cost, tool calls and scoring](../technical/architecture/call-measurement.md).

**Historical design.** For the implementation as of 2026-12-17, see [features and production verification](../technical/production-readiness.md). The status and examples below describe the original plan.

**Status (2026-12-02):** **Layout chosen: Options A + B, with D on phones** ([jump to it](#chosen-layout)). Nothing is built. These are ASCII wireframes, not final designs. All names, numbers and costs are made up. Labels are in English for now; whether the portal is in Spanish is still an open decision.

## Start from the workflow, not the screens

Watching a transcript is not the job. The business owner's real job is: **"Did any caller need me, and is the agent missing information?"** So a good call tracker is a **work queue** with a live view on top, not just a log viewer.

```mermaid
flowchart LR
    A[Call comes in] --> B[Live: owner may watch]
    B --> C[Call ends]
    C --> D{Needs a person?}
    D -- no --> E[Done]
    D -- yes --> F[Follow-up board]
    F --> G[Owner calls back, marks done]
    C --> H{Agent could not answer?}
    H -- yes --> I[Gaps list]
    I --> J[Owner adds answer to context]
    J --> K[Publishes new version]
    K -. next calls improve .-> A
```

Editable source: [transcript-portal-workflow.mmd](../technical/architecture/transcript-portal-workflow.mmd). Alt text: a call goes live, ends, and either closes, joins the follow-up board for the owner, or adds an unanswered question to a gaps list that feeds the business context editor. All of it is planned.

Two loops come out of this:

1. **Follow-up loop:** calls that need a human → queue → owner acts → done.
2. **Improvement loop:** questions the agent couldn't answer → gaps list → context edit → better next call.

### Who uses it

This table lists each type of user and what they need first.

| User | Main question | Needs most |
|---|---|---|
| Business owner (tenant) | "Who needs a callback? What did the agent get wrong?" | Follow-up board, transcript, context editor, phone-friendly |
| Business staff (tenant viewer) | "What happened on that call?" | Call list and transcript, read-only |
| Platform admin (you) | "Is every business working? What is it costing?" | All-tenant overview, live count, minutes, errors |

### What the workflow adds to the data model

These fields are not in the [plan's data model](../technical/architecture/transcript-portal.md#data-model-planned) yet. Add them when building the follow-up and gaps features.

| Field | Purpose | How it gets set |
|---|---|---|
| `calls.follow_up` (`none`, `to_call_back`, `in_progress`, `done`) | Drives the follow-up board columns | Manually by the owner first; later by an agent tool call (roadmap phase 3) |
| `calls.follow_up_note`, `calls.assigned_to` | Who calls back and what to say | Owner |
| `calls.summary`, `calls.topic` | One-line topic in lists, short summary in details | Post-call text model (open decision in the plan) |
| `unanswered_questions` table | Gaps list | Agent tool call when it has no answer, or the post-call summary |

Cost, tool call and score tables are defined in [Call cost, tool calls and scoring](../technical/architecture/call-measurement.md#data-model-additions).

## Option A — Three-pane live inbox

The layout used by support inboxes such as Intercom and Front. Call list on the left, transcript in the middle, details and follow-up on the right. The left tabs (Live / Follow-up / All) make it a work queue.

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ ● Fumifaster ▾   Calls   Follow-ups (2)   Context   Team                     You ▾       │
├─────────────────────────┬────────────────────────────────────────┬───────────────────────┤
│ Live | Follow-up | All  │ ● LIVE   •••• 4821            02:14    │ CALL DETAILS          │
│ Search calls…           │────────────────────────────────────────│───────────────────────│
│─────────────────────────│ AGENT                                  │ Number   •••• 4821    │
│ ● LIVE                  │ Hola, gracias por llamar a             │ Started  10:42        │
│ •••• 4821          02:14│ Fumifaster. ¿En qué le puedo ayudar?   │ Duration 02:14        │
│ "Tienen servicio en…"   │                                        │ Context  v3           │
│                         │         CALLER · transcribed           │───────────────────────│
│ TODAY                   │         Quiero fumigar mi casa,        │ FOLLOW-UP             │
│ ! •••• 1190        10:05│         tengo cucarachas.              │ [ ] Needs follow-up   │
│ "¿Cuánto cuesta…?"      │                                        │ Note:                 │
│ ✓ •••• 7734         9:41│ AGENT                                  │ [                 ]   │
│ "Horario del sábado"    │ Con gusto. ¿Es casa o negocio?         │───────────────────────│
│ ✓ •••• 2208         9:02│                                        │ Events ▸              │
│                         │         CALLER · transcribed           │                       │
│ YESTERDAY ▸             │         Casa, en Playa del Ca▌         │                       │
│                         │                                        │                       │
│                         │              [ ↓ Jump to latest ]      │                       │
└─────────────────────────┴────────────────────────────────────────┴───────────────────────┘
```

- **Good for:** watching live calls and working through follow-ups one by one without changing pages.
- **Weak at:** seeing the whole day at a glance; needs a wide screen.

## Option B — Follow-up board

A Kanban board (columns of cards, like Trello). Each call is a card that moves from Live to Follow-up to Done. Clicking a card opens a drawer with the summary and transcript.

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ ● Fumifaster ▾   Calls   Follow-ups (2)   Context   Team                     You ▾       │
├────────────────────┬────────────────────┬────────────────────┬───────────────────────────┤
│ LIVE (1)           │ FOLLOW-UP (2)      │ DONE TODAY (5)     │ •••• 1190 · 10:05      ✕  │
│  ┌────────────────┐│  ┌────────────────┐│  ┌────────────────┐│───────────────────────────│
│  │● •••• 4821 2:14││  │•••• 1190  10:05││  │•••• 7734   9:41││ SUMMARY (planned)         │
│  │Tienen servicio…││  │Pidió precio    ││  │Horario sábado  ││ Asked the price of a      │
│  └────────────────┘│  └────────────────┘│  └────────────────┘│ house fumigation. Agent   │
│                    │  ┌────────────────┐│  ┌────────────────┐│ gave the published phone. │
│                    │  │•••• 5512   9:30││  │•••• 2208   9:02││───────────────────────────│
│                    │  │Quiere una cita ││  │Servicios       ││ TRANSCRIPT ▾              │
│                    │  └────────────────┘│  └────────────────┘│ AGENT  Hola, gracias…     │
│                    │                    │   + 3 more         │ CALLER ¿Cuánto cuesta…    │
│                    │                    │                    │ AGENT  No tengo precios…  │
│                    │                    │                    │───────────────────────────│
│                    │                    │                    │ [ Mark done ] [ Assign ]  │
└────────────────────┴────────────────────┴────────────────────┴───────────────────────────┘
```

- **Good for:** a team sharing follow-up work; seeing how much is open at a glance.
- **Weak at:** reading transcripts (the drawer is narrow); feels empty with few calls a day.

## Option C — Dashboard and table

The classic admin layout, close to LC Portal's classes list: a row of totals, a live strip, and a filterable table built with TanStack Table. A row opens a full call page.

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ ● Fumifaster ▾   Calls   Follow-ups (2)   Context   Team                     You ▾     │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ TODAY   Calls 14     Minutes 38     Follow-ups open 2     Agent couldn't answer 3      │
│────────────────────────────────────────────────────────────────────────────────────────│
│ LIVE NOW   ● •••• 4821   02:14   "Tienen servicio en…"                [ Watch ]        │
│────────────────────────────────────────────────────────────────────────────────────────│
│ Status ▾    Date: Today ▾    Search…                                       Export      │
│                                                                                        │
│ STATUS     TIME    NUMBER      LENGTH   TOPIC                      FOLLOW-UP           │
│ ─────────  ──────  ──────────  ───────  ─────────────────────────  ─────────           │
│ ● Live     10:42   •••• 4821   02:14    Service area               —                   │
│ Ended      10:05   •••• 1190   04:05    Price request              ! Open              │
│ Ended       9:41   •••• 7734   01:12    Saturday hours             —                   │
│ Ended       9:30   •••• 5512   03:20    Wants appointment          ! Open              │
│ Abandoned   9:02   •••• 2208   00:08    —                          —                   │
│                                                                                        │
│ Click a row → full call page (transcript + details)          ‹ 1 2 3 ›                 │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

- **Good for:** owners who review calls once or twice a day; counts and trends; export.
- **Weak at:** live watching (it's a strip, not a view); one more click to read a transcript.

## Option D — Phone first

Three screens that take turns on a phone: list → transcript → details sheet that slides up. This is how Option A collapses on a narrow screen.

```text
┌────────────────────────────┐   ┌────────────────────────────┐   ┌────────────────────────────┐
│ Fumifaster ▾        ☰      │   │ ‹ Back   ● •••• 4821 02:14 │   │ Details               ✕    │
├────────────────────────────┤   ├────────────────────────────┤   ├────────────────────────────┤
│ Live | Follow-up | All     │   │ AGENT                      │   │ Number   •••• 4821         │
│────────────────────────────│   │ Hola, gracias por llamar   │   │ Duration 02:14             │
│ ● LIVE  •••• 4821  02:14   │   │ a Fumifaster…              │   │ Context  v3                │
│ Tienen servicio en…        │   │                            │   │────────────────────────────│
│────────────────────────────│   │       CALLER · transcribed │   │ [ ] Needs follow-up        │
│ ! •••• 1190       10:05    │   │       Quiero fumigar mi    │   │ Note:                      │
│ ¿Cuánto cuesta…?           │   │       casa…                │   │ [                     ]    │
│────────────────────────────│   │                            │   │                            │
│ ✓ •••• 7734        9:41    │   │ AGENT                      │   │ [ Save ]                   │
│ Horario del sábado         │   │ ¿Es casa o negocio?        │   └────────────────────────────┘
│────────────────────────────│   │                            │
└────────────────────────────┘   │ [ Details ▴ ]              │
                                 └────────────────────────────┘
```

- **Good for:** owners who check calls between jobs, which will be most of them.
- **Weak at:** editing the business context; that stays a desktop task.

## Comparison

This table compares the four options against the workflow above.

| Need | A Inbox | B Board | C Dashboard | D Phone |
|---|---|---|---|---|
| Watch a live call | Best | Weak | Weak | Good |
| Work the follow-up queue | Good | Best | Good | Good |
| Read a full transcript | Best | Weak | Good | Good |
| See the day at a glance | Weak | Good | Best | Weak |
| Few calls a day (pilot) | Good | Weak | Good | Good |
| Build effort | Medium | Medium | Low | Comes with A |

## Recommendation

**Build Option A, with Option D as its phone layout, and add Option C's totals row later.**

- A covers both workflow loops on one screen: the **Follow-up** tab is the queue, and the transcript is always one click away.
- D isn't extra work: it's A with the panes stacked, which TanStack Router handles with the same routes (`/calls`, `/calls/$callId`).
- C's totals row ("Calls 14, Minutes 38, Follow-ups open 2") can sit above A's list once there's enough volume to make numbers meaningful.
- This first pass suggested skipping B for the pilot. The [decision below](#chosen-layout) builds B too, as the follow-up screen.

## Chosen layout

**Decision (2026-12-02):** build **A (Calls inbox) and B (Follow-up board)** as two screens with separate jobs, and use **D** as the phone layout for both. The wireframes below also show what each part of a call costs to run, the tools the agent calls, and the score after the call. Costs are visible to the platform admin only ([decided 2026-12-02](../technical/architecture/call-measurement.md#who-sees-what)).

### How A and B split the work

The rule: **A is for understanding a call; B is for acting on it.** Each fact appears on one screen, and the other links to it.

This table shows which screen owns each piece of information or action.

| Information or action                     | Calls inbox (A)                                | Follow-up board (B)                    |
| ----------------------------------------- | ---------------------------------------------- | -------------------------------------- |
| Live calls, transcript, tool calls        | **Owns**                                       | Link: "Open call →"                    |
| Score breakdown and cost                  | **Owns**                                       | Score number only, on the card         |
| Send a call to follow-ups                 | **Owns** (one button)                          | —                                      |
| Follow-up status, assignee, callback note | Shows status only, with "Open in follow-ups →" | **Owns**                               |
| Why the call needs a callback             | —                                              | **Owns** (summary + flagged criterion) |
| Earlier calls from the same number        | —                                              | **Owns**                               |
| Moving work along (start, done)           | —                                              | **Owns**                               |

The flow between them:

1. A call ends. The scoring job or the agent flags it, or you press **Send to follow-ups** in A. It appears in B's **To call back** column.
2. In B, assign it, add a note, and move it to **In progress**. When you need the details, **Open call →** opens it in A.
3. After calling back, press **Done**. A shows the status as done; nothing else changes in A.

There is no **Live** column on the board and no follow-up tab in the inbox, so neither screen repeats the other.

### Calls inbox (A) during a live call

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ ● Fumifaster ▾   Calls   Follow-ups (2)   Context   Team                     You ▾       │
├─────────────────────────┬────────────────────────────────────────┬───────────────────────┤
│ Live | Today | All      │ ● LIVE  •••• 4821  02:14   ~$0.045     │ SCORE                 │
│ Search calls…           │────────────────────────────────────────│───────────────────────│
│─────────────────────────│ AGENT                 $0.0021 · 0.6 s  │ After the call ends   │
│ ● LIVE                  │ Hola, gracias por llamar a             │                       │
│ •••• 4821          02:14│ Fumifaster. ¿En qué le puedo ayudar?   │ COST SO FAR (admin)   │
│ ~$0.045 so far          │                                        │───────────────────────│
│                         │         CALLER · transcribed  $0.0004  │ Agent turns   $0.0350 │
│ TODAY        time  score│         Quiero fumigar en Tulum.       │ Caller text   $0.0021 │
│ ! •••• 1190  10:05   58 │                                        │ Tools         $0.0000 │
│   Price request  $0.113 │ ⚙ check_service_area("Tulum")          │ Phone (est.) ~$0.0076 │
│ ✓ •••• 7734   9:41   91 │   → no coverage · ok · 120 ms          │ Total        ~$0.0447 │
│   Saturday hrs   $0.041 │                                        │───────────────────────│
│ ✓ •••• 2208   9:02   86 │ AGENT                 $0.0038 · 0.9 s  │ FOLLOW-UP             │
│   Services       $0.062 │ Por ahora no damos servicio en         │ Not on the board      │
│                         │ Tulum. ¿Le doy nuestro teléfono?       │ [ Send to follow-ups ]│
│                         │                                        │                       │
│                         │         CALLER · transcribed           │                       │
│                         │         Sí, por fa▌                    │                       │
│                         │                                        │                       │
│                         │              [ ↓ Jump to latest ]      │                       │
└─────────────────────────┴────────────────────────────────────────┴───────────────────────┘
```

How to read it:

- **`~$0.045 so far`:** the call's running cost. The `~` means it includes the estimated phone charge.
- **`$0.0021 · 0.6 s` beside an agent line:** what that turn cost, and how long the agent took to start answering.
- **`$0.0004` beside a caller line:** the speech-to-text cost for that line.
- **`⚙` line:** a tool call, shown where it happened, with result, status and time. Planned for roadmap phase 3; the agent has no tools today.
- **Numbers after the time in the list:** the score of each ended call.

### Calls inbox (A) after the call: score and cost

Left: the right-hand pane on desktop once the call has ended. Right: the same information as the phone details sheet. Follow-up shows only its status and a link to the board.

```text
┌────────────────────────────────────┐   ┌──────────────────────────────┐
│ Ended call · •••• 1190 · 4:05      │   │ Details               ✕      │
├────────────────────────────────────┤   ├──────────────────────────────┤
│ SCORE                58 / 100      │   │ Score 58 / 100               │
│────────────────────────────────────│   │ ⚑ Follows rules 2/5          │
│ Accuracy          ●●●○○  3         │   │   Asked for the address      │
│ Follows rules     ●●○○○  2  ⚑      │   │   (line 14)                  │
│ Resolved need     ●●●●○  4         │   │ [ All criteria ▾ ]           │
│ Clarity, tone     ●●●●●  5         │   │──────────────────────────────│
│ Speed  avg 0.8 s           ✓       │   │ Minutes   4:05               │
│ Tools  1 call, 0 errors    ✓       │   │ Cost      $0.113 (admin)     │
│                                    │   │──────────────────────────────│
│ ⚑ Asked for the caller's           │   │ Follow-up: To call back      │
│   address (line 14)                │   │ [ Open in follow-ups → ]     │
│   [ Jump to line 14 ]              │   │                              │
│────────────────────────────────────│   │ [ Agree ] [ Disagree ]       │
│ COST (admin)                       │   └──────────────────────────────┘
│ Agent turns (9)       $0.091       │
│ Caller text           $0.006       │
│ Tools                 $0.000       │
│ Phone (actual)        $0.014       │
│ Scoring + summary     $0.002       │
│ Total                 $0.113       │
│ Per minute            $0.028       │
│ Per turn  ▁▂▂▃▄▄▅▆▇                │
│────────────────────────────────────│
│ FOLLOW-UP  To call back            │
│ [ Open in follow-ups → ]           │
│────────────────────────────────────│
│ YOUR RATING  [ Agree ] [ Disagree ]│
└────────────────────────────────────┘
```

How to read it:

- **Score 0–100** with each criterion rated 1–5. A `⚑` marks the criterion that pulled it down, with the transcript line as evidence.
- **Cost** splits into agent turns, caller speech-to-text, tools, the phone line (actual, from Twilio, once known) and the after-call scoring. `Per turn ▁▂▃…` shows each agent turn costing more as the conversation gets longer.
- **Agree / Disagree** is the owner's own rating, used to check the AI score.

### Follow-up board (B)

Three columns of work. Each card shows the masked number, score, topic, age and who is on it. The drawer holds everything needed to make the callback, and links to the inbox for the transcript instead of repeating it.

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ ● Fumifaster ▾   Calls   Follow-ups (2)   Context   Team                     You ▾       │
├─────────────────────┬─────────────────────┬─────────────────────┬────────────────────────┤
│ TO CALL BACK (2)    │ IN PROGRESS (1)     │ DONE THIS WEEK (4)  │ •••• 1190 · 10:05   ✕  │
│  ┌────────────────┐ │  ┌────────────────┐ │  ┌────────────────┐ │────────────────────────│
│  │•••• 1190 · 58  │ │  │•••• 6630 · 88  │ │  │•••• 3017 · 90  │ │ WHY IT'S HERE          │
│  │Price request   │ │  │Hotel quote     │ │  │Called back ✓   │ │ Asked for a price;     │
│  │2 h ago         │ │  │Yesterday       │ │  │Mon             │ │ agent gave the phone.  │
│  │Unassigned      │ │  │Ana             │ │  │You             │ │ Score 58 ⚑ rules       │
│  └────────────────┘ │  └────────────────┘ │  └────────────────┘ │────────────────────────│
│  ┌────────────────┐ │                     │   + 3 more          │ Assign  [ Ana ▾ ]      │
│  │•••• 5512 · 74  │ │                     │                     │ Note:                  │
│  │Wants a visit   │ │                     │                     │ [ Llamar después  ]    │
│  │3 h ago         │ │                     │                     │ [ de las 4 pm     ]    │
│  │Unassigned      │ │                     │                     │────────────────────────│
│  └────────────────┘ │                     │                     │ Same caller: 1 earlier │
│                     │                     │                     │ [ Open call → ]        │
│                     │                     │                     │────────────────────────│
│                     │                     │                     │ [ Start ] [ Done ]     │
└─────────────────────┴─────────────────────┴─────────────────────┴────────────────────────┘
```

- **To call back:** flagged calls nobody has started. Oldest first, so nothing waits too long.
- **In progress:** someone is on it. The card shows who.
- **Done this week:** finished callbacks. Older ones are hidden but still searchable.
- **Drag and drop** moves a card on desktop; the **Start** and **Done** buttons do the same thing on any screen.

### Follow-up board (B) on a phone

A phone is too narrow for columns, so the board becomes one list grouped by column. Tapping a card opens the same drawer as a full screen.

```text
┌──────────────────────────────┐
│ Follow-ups (2)        ☰      │
├──────────────────────────────┤
│ TO CALL BACK                 │
│──────────────────────────────│
│ •••• 1190 · 58 · 2 h         │
│ Price request      Unassigned│
│──────────────────────────────│
│ •••• 5512 · 74 · 3 h         │
│ Wants a visit      Unassigned│
│──────────────────────────────│
│ IN PROGRESS                  │
│──────────────────────────────│
│ •••• 6630 · 88 · 1 d         │
│ Hotel quote        Ana       │
│──────────────────────────────│
│ DONE THIS WEEK (4) ▸         │
└──────────────────────────────┘
```

## Supporting screens

Two more screens complete the workflow. Both are in the plan's scope, which says what each does and when it is built: [context editor](../technical/architecture/transcript-portal.md#business-context-editor-improvement-loop) and [admin overview](../technical/architecture/transcript-portal.md#platform-admin-overview-you-only).

### Business context editor (improvement loop)

Left: sections and version history. Middle: the form, with questions from calls the agent couldn't answer. Right: the exact prompt the agent will get, and what changed.

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ ● Fumifaster ▾   Calls   Follow-ups (2)   Context   Team                     You ▾     │
├────────────────────┬──────────────────────────────────────┬────────────────────────────┤
│ SECTIONS           │ HOURS                 Draft v4       │ AGENT PROMPT PREVIEW       │
│────────────────────│──────────────────────────────────────│────────────────────────────│
│ ▸ Profile          │ Mon–Fri   07:00 – 20:00              │ Eres el asistente virtual  │
│   Hours            │ Sat       07:00 – 14:00  ✎           │ de Fumifaster…             │
│   Services         │ Sun       Closed                     │ Horario: lunes a viernes   │
│   Service area     │                                      │ 07:00–20:00; sábado        │
│   FAQs (6)         │ Notes for the agent:                 │ 07:00–14:00…               │
│   Rules            │ [ Emergencias: dar el número   ]     │                            │
│────────────────────│ [ publicado.                   ]     │ Changes vs v3:             │
│ VERSIONS           │                                      │ + sábado 07:00–14:00       │
│ v4 draft (you)     │ FROM CALLS: AGENT COULDN'T ANSWER    │ - sábado 07:00–20:00       │
│ v3 published       │ • ¿Trabajan en Tulum? (2 calls)      │                            │
│ v2                 │   [ Add to Service area ]            │                            │
│ v1                 │                                      │                            │
│                    │ [ Save draft ]   [ Publish v4 ]      │                            │
└────────────────────┴──────────────────────────────────────┴────────────────────────────┘
```

### Platform admin overview (you only)

All businesses on one table, with today's cost, cost per call and average score. Clicking a row opens that business's portal, with a banner saying you are viewing as admin. **Costs & rates** is where the price table is kept up to date.

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ Platform admin   Tenants   Numbers   Costs & rates   Health                 You ▾      │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ ALL BUSINESSES   Live now 1   Calls today 14   Cost today $1.21   Avg score 82         │
│                                                                                        │
│ BUSINESS      LIVE  CALLS  MINUTES  COST TODAY  COST/CALL  AVG SCORE  OPEN F/U         │
│ ────────────  ────  ─────  ───────  ──────────  ─────────  ─────────  ────────         │
│ Fumifaster    1     14     38       $1.21       $0.086     82         2                │
│ Demo tenant   0     0      0        $0.00       —          —          0                │
│                                                                                        │
│ Row click → open that business's portal as admin (banner shows "Viewing as admin")     │
│ Costs & rates → edit price_rates (effective dates), monthly cost by business           │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

## Next step

The inbox goes into the plan's build steps 6–8, the board into step 16, and cost and score into the [measurement build steps](../technical/architecture/call-measurement.md#build-steps) 10–13. The fields in [What the workflow adds](#what-the-workflow-adds-to-the-data-model) go into the schema in step 3.
