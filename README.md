# TestForge

A visual, scratch-style end-to-end test builder powered by Playwright.

## Features

### Visual Node Editor
- **SVG canvas**: providing visual cards for each stage of your test
- **Wire connections**: drag between nodes to define test flow
- **Auto-layout**: organize nodes automatically with one click

### Browser Recording
- **Live recording**: record from a real browser (Chromium, Firefox, or WebKit)
- **Multi-strategy selectors**: generates `data-testid`, ARIA role, text content, CSS, and XPath selectors ranked by resilience
- **Captures** clicks, typing, dropdowns, keyboard shortcuts, scrolling, navigation, dialogs, downloads, file uploads, and iframe interactions
- **Pause & resume**: the browser stays open across recording phases unless restarted

### Step Types
| Category | Steps |
|----------|-------|
| **Navigation** | Navigate, Click, Fill, Select, Keypress, Scroll, Hover, Drag & Drop, File Upload |
| **Control Flow** | Conditional (if/else), Loop (count or condition), Function Call |
| **Assertions** | Text equals/contains/matches, visible/hidden, enabled/disabled, attribute, CSS property, element count, page title/URL, JS eval |
| **Variables** | Define Variable, Return Value |
| **Media** | Screenshot, Screen Record (start/end block) |
| **Utility** | Wait (timeout, selector, navigation, network idle), Group |

### Code Generation
- **Graph-walking generator**: walks the node graph and emits correct Playwright TypeScript code
- Handles conditionals with if/else branches, loops with for/while, screen recording blocks, function calls, and disconnected nodes (commented out)
- Switch between the visual canvas and the generated code view at any time

### Functions
- **Reusable functions**: define parameterized step sequences and call them from any test
- **Parameters**: string, number, and boolean parameters with `{{variable}}` substitution
- **Return values**: functions can return values to the caller
- Function steps with errors are highlighted in the canvas during replay

### Assertions
- **Point-and-click**: pick an element in the browser and build assertions on it
- **AI-assisted**: describe assertions in natural language and an Ollama LLM converts them to structured assertions (Could handle other api's eventually)
- **Network assertions**: assert on HTTP response status codes

### Project Management
- **File tree explorer**: open a folder, browse test files, create/rename/delete files
- **Tabbed editor**: open multiple test files and functions as tabs
- **Validation**: warns about missing URLs, selectors, or broken function references

### Settings
- **Persistent settings**: preferences saved to localStorage and restored on launch
- **Browser selection**: Chromium, Firefox, or WebKit
- **Viewport size**: configurable default width and height
- **HTTP credentials**: username/password for HTTP authentication
- **Theme**: light, dark, or system
- **Ollama configuration**: model name and base URL for AI assertion generation

### Replay Engine
- **Full replay**: replay all steps in order with live progress indicators
- **Step-by-step execution**: execute any single step on demand
- **Auto-relaunch**: if the browser was closed, replay automatically relaunches it with the same settings
- **Error reporting**: failed steps highlighted in red with error details in the console

## Getting Started

### Prerequisites

- **Node.js** 18+ and npm
- **Windows** 10/11 (macOS/Linux may work but are untested)

### Install

```bash
npm install
npx playwright install
```

### Development

```bash
npm run dev
```

### Build

```bash
npm run build
```
### Create .exe

- Run powershell as an administrator
- Navigate to application's directory

```bash
npm run build; npm run package
```

## Test File Format

Tests are stored as `.testforge.json` files: human-readable JSON that includes steps, canvas positions, and wire connections.

## Tech Stack

- **Electron**: desktop shell
- **React 18** + **TypeScript**: UI framework
- **Tailwind CSS**: styling
- **Zustand**: state management
- **Playwright**: browser automation

## License

MIT
