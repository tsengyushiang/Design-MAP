# Agent protocol

How an agent and Design MAP work together over MCP. The platform **sees only tool calls**: not what
the agent thinks, nor when it is done. Most rules below exist so that the agent says it.

This is the overview. The full behaviour is in [design.md](../design.md#context), the code layout in
[architecture.md](architecture.md). Update this page with every change to how calls work.

## A typical exchange

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant A as Agent
    participant P as Design MAP (MCP)
    participant D as User's computer

    U->>A: "Make the search and activity screens"
    A->>P: get_context(project, prompt, replyingTo)
    P-->>A: screens, specification, latest messages + turn: 3bead0e7

    Note over A,P: later calls for this message pass the turn only

    A->>P: create_screen(turn, name: "search")
    A->>P: update_file / edit_file(turn, …)
    P-->>A: result + warnings (to be fixed)
    A->>P: report_done(turn, summary, more: true)
    P-->>A: asks to save a copy
    A->>D: curl the .designmap export

    A->>P: create_screen(turn, name: "activity")
    P-->>A: result + notice: the user added 1 comment
    A->>U: Do the comment first?
    U->>A: After this

    A->>P: report_done(turn, summary)
    P-->>A: asks to save a copy
    A->>D: curl the .designmap export
    A->>U: Done
```

## The life of one message

```mermaid
flowchart TD
    S([User sends a message]) --> F["First call<br/>prompt + replyingTo"]
    F --> T["The result names a turn"]
    T --> W["Later calls pass the turn"]
    W --> Q{Piece finished?}
    Q -- No --> W
    Q -- "Yes, more follows" --> M["report_done(more: true)<br/>ends a part, not shown as done"]
    M --> W
    Q -- "All of it" --> E["report_done<br/>shown as done"]
```

## Rules

### 1. What a call carries

| Field | When | Content |
|---|---|---|
| `prompt` | First call of a message | What the user typed, word for word |
| `replyingTo` | With `prompt` | The agent's question this message answers, or `""` |
| `turn` | Later calls | The id the first call returned |
| `project` | Nearly every call | Project name. Ask the user when unclear, never guess |

```jsonc
// First call
get_context({ "project": "threads", "prompt": "yes", "replyingTo": "Add a dark mode?" })
// → … + "turn: 3bead0e7"

// Later
read_file({ "project": "threads", "turn": "3bead0e7", "file": "features/home/home.html" })
```

Turns are forgotten when the server restarts: the call is refused and the agent sends `prompt` again.

### 2. How calls are recorded

- **One user message is one record**: every call and the files changed.
- Subagents passing the same turn, or the same words, are recorded together.
- `report_done(more: true)` ends a part of the record. Of each part the latest 300 calls are kept.
- `report_done` without `more` ends the message. The same words sent again start a new record.

```jsonc
report_done({ "project": "threads", "turn": "3bead0e7",
              "summary": "Search: added the search field and suggested accounts", "more": true })
report_done({ "project": "threads", "turn": "3bead0e7",
              "summary": "Activity: lists follows and replies" })
```

### 3. Reading and writing

| To | Call |
|---|---|
| Start | `get_context` (`kit: true` for a project not known yet) |
| Change part of a file | `edit_file` |
| Add or rewrite a file | `update_file` |
| Reuse UI | `create_component`, `insert_component` |
| Record steps between screens | `add_interaction` |
| Declare states of a screen | `set_states` |
| Check | `check_screens` (`layout: true` measures the layout) |

- Writes return `warnings`: fix them.
- **No overwriting of others' changes**: replacing a whole file that changed since the message last
  saw it is refused; read it again first.
- **No undo**: nothing is kept of how files were.
- Keep the specification in `spec/` in step with the screens.
- The agent does not try screens in a browser: the user does.

### 4. Comments

The user writes comments on screens, the agent takes them with `get_prompt`. The platform cannot call
the agent; it can only add a notice **to the answer of a call**:

- An agent that is checking for comments takes them and does them all.
- An agent in the middle of something else asks the user whether to do them first.

An agent that makes no call hears of nothing.

### 5. Design system

- Each project has its own copy (tokens, terminology, base styles, components, fonts).
- Changing the shared system changes **no** project.
- `sync_design_system` brings the latest into a project, only when the user asks.

### 6. Copies

The answer to `report_done` for a project asks the agent to save the export under **the directory it
was started in**, in `design-map-backups/`:

```sh
curl -sf --create-dirs -o "design-map-backups/threads-20261226-2230.designmap" \
  "http://localhost/api/export?project=threads"
```

- Only when the piece changed the project, and only an agent that can run commands.
- The platform writes nothing on the user's computer.
- To restore, import the file in the app.

## What is enforced and what is asked

| The platform enforces | The agent is asked to |
|---|---|
| A call without `prompt` or `turn` is refused | Pass `prompt` word for word |
| A whole-file write does not overwrite others' changes | Fix `warnings` |
| Every call is recorded | Call `report_done`, after each piece |
| Comment notices come with answers | Ask the user before switching to comments |
| A report is answered with the copy instruction | Actually save the copy |

The right column cannot be forced. A record without parts, a message never shown as done or a missing
copy usually means the agent skipped it.
