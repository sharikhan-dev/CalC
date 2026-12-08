# Casio-Style Scientific Calculator Web App

A browser-based, pixel-faithful simulation of three Casio scientific calculators:

| Version | Target model | Era / Display |
|---|---|---|
| **Basic** | FX-82ES (PLUS) | Natural Textbook Display, dot-matrix |
| **Advanced** | FX-991ES (PLUS) | Natural Textbook Display, dot-matrix |
| **ClassWiz** | FX-991CW | High-resolution display, ClassWiz-style menus |

> **Disclaimer:** This is an independent educational project. It is not affiliated with or endorsed by Casio. Do not use Casio logos, trademarks or exact artwork. Use a generic brand label (e.g. "SCI-CALC 82", "SCI-CALC 991", "SCI-CALC CW") and original key artwork that merely follows the same layout.

---

## 1. Goals

0. **This is a real-calculator simulator**, not just a calculator app. Look, feel, sound, key behaviour and results must match the physical device on both phone and PC.
1. Three separate calculators, selectable from one single-page website (model switcher tabs at the top, plus optional deep links `#/82es`, `#/991es`, `#/991cw`).
2. The UI looks and feels like the physical calculator: same key layout, shift/alpha colours, key-press feedback, key click sounds, LCD look.
3. Every function that the real calculator supports works, with the same behaviour (exact fractions, surds, π, replay history, cursor editing, etc.).
4. Works on desktop (mouse + keyboard) and mobile (touch), offline-capable (PWA).

### Non-goals
- Not a CAS. Results are exact only where the real calculator is exact (fractions, √, π multiples).
- No graphing (none of these three models graph).
- No exam-mode certification.

---

## 2. Requirements

### 2.1 Functional requirements: common to all three

| ID | Requirement |
|---|---|
| F-01 | Natural textbook display: fractions, √, x², xⁿ, ⁿ√, e^, log base, Σ, ∫, d/dx rendered as 2D math in the editor and result. |
| F-02 | Cursor-based editing: ◀ ▶ move, DEL, INS (SHIFT+DEL) toggles insert/overwrite, AC clears. |
| F-03 | Replay: ▲ ▼ browse previous expressions and results (history ~ 150 bytes memory-limit behaviour optional). |
| F-04 | Ans, PreAns (991 models), 9 variable memories A, B, C, D, E, F, X, Y, M with STO, RCL, M+, M−. |
| F-05 | SHIFT and ALPHA key states with indicator icons (S, A) on LCD. |
| F-06 | S⇔D toggle between exact (fraction / surd / π) and decimal; a ⇔ fraction/mixed-number toggle. |
| F-07 | Angle units: Deg, Rad, Gra (SETUP and the DRG▸ menu). |
| F-08 | Number formats: Norm 1, Norm 2, Fix n, Sci n, ENG notation (ENG / ←ENG keys). |
| F-09 | SETUP menu: MthIO / LineIO, angle unit, number format, fraction format (ab/c, d/c), decimal mark, STAT display, etc. |
| F-10 | Error handling identical to the real device: Math ERROR, Syntax ERROR, Stack ERROR, Argument ERROR, with "◀ ▶ to locate the error" behaviour. |
| F-11 | Arithmetic precedence and implied multiplication identical to the real device (e.g. `2π`, `2(3)`, `1÷2π` rules). |
| F-12 | Precision: 15-digit internal mantissa display up to 10 digits, 99-bit-like behaviour approximated with a decimal / big-number library. |
| F-13 | Reset: SHIFT 9 (CLR) → Setup / Memory / All, with Yes/No confirmation. |
| F-14 | Keyboard mapping for PC (digits, + − * /, Enter = `=`, Backspace = DEL, Esc = AC, arrow keys, letters for ALPHA vars). |
| F-15 | Power: ON, SHIFT AC (OFF), auto-power-off animation optional. Contrast not needed. |

### 2.2 Functions by model (reference checklist)

Treat this as the acceptance checklist. **Verify each line against the official manual of the exact model/edition before implementing**, since "PLUS", "A", "2nd edition" variants differ slightly.

#### FX-82ES (PLUS): Basic

| Area | Functions |
|---|---|
| Modes | COMP, STAT, TABLE |
| Arithmetic | + − × ÷, ( ), %, ±, EXP (×10ˣ), fractions (a b/c, d/c), mixed numbers |
| Powers/roots | x², x³, xʸ (^), √, ∛, ˣ√, x⁻¹ |
| Logs/exp | log, ln, 10ˣ, eˣ, log_a b |
| Trig | sin, cos, tan, sin⁻¹, cos⁻¹, tan⁻¹, sinh, cosh, tanh, and inverses (HYP) |
| Combinatorics | n!, nPr, nCr |
| Random | Ran#, RanInt# |
| Misc | Abs, Rnd, Pol(, Rec(, ° ′ ″ (sexagesimal) and ▸DMS, π, e |
| Conversions/constants | Per manual of the specific edition (verify availability) |
| STAT | 1-VAR, A+BX, _+CX², ln X, e^X, A·B^X, A·X^B, 1/X; sums, mean, σ, s, regression coefficients, ŷ / x̂ estimates |
| TABLE | f(x) table with Start, End, Step |
| Memory | Ans, A–F, X, Y, M with STO/RCL/M+ |

#### FX-991ES (PLUS): Advanced
Everything in FX-82ES, plus:

| Area | Functions |
|---|---|
| Modes | COMP, CMPLX, STAT, BASE-N, EQN, MATRIX, TABLE, VECTOR |
| Calculus | ∫dx (numerical integration), d/dx (numerical derivative), Σ( sum |
| Solve | SOLVE (Newton-style solver), CALC (evaluate with variables) |
| EQN | Simultaneous 2–3 unknowns, polynomial degree 2–3 (complex roots where applicable) |
| CMPLX | Rectangular/polar input and output, Conjg, Arg, Abs, ▸r∠θ, ▸a+bi |
| BASE-N | DEC / HEX / BIN / OCT, And, Or, Xor, Xnor, Not, Neg, signed ranges |
| MATRIX | Up to 3×3, MatA/B/C/Ans, add, multiply, det, Trn, inverse, scalar ops |
| VECTOR | 3D vectors VctA/B/C/Ans, add, dot, cross, Abs, angle |
| Number theory | Prime factorization (`FACT` / ▸), GCD/LCM, quotient/remainder (where edition supports) |
| Constants/conv | 40 scientific constants (SHIFT 7), 40 unit conversions (SHIFT 8) |
| Misc | Engineering symbols (k, M, G, m, µ, n, p, f), PreAns, ENG shift, Rnd, RanInt |

#### FX-991CW: ClassWiz-style
Everything functional in FX-991ES, re-organised under a **HOME menu** with high-resolution display, plus:

| Area | Functions |
|---|---|
| Menu apps | Calculate, Complex, Statistics, Distribution, Spreadsheet, Table, Equation/Func, Inequality, Verify, Matrix, Vector, Ratio, Base-N, Math Box, Periodic Table (verify the exact list on your unit/manual) |
| Statistics | 1-var, 2-var, many regression types, residual, box plot / stat graphs in display if supported |
| Distribution | Normal, Binomial, Poisson (PD, CD, inverse) and others per manual |
| Spreadsheet | Grid cells (e.g. A1…), formulas, fill, recalculation, statistics on columns |
| Equation/Func | Simultaneous (up to 4 unknowns), polynomial (up to degree 4), user f(x) |
| Inequality | Polynomial inequalities (degree 2–4) |
| Verify | Check whether an equation/identity is True/False |
| Ratio | a:b = x:d solving |
| Math Box | Dice, coin, random-number helpers |
| Periodic Table | Element data and molar mass (verify) |
| Extras | More constants and conversions, QR-code share (can be stubbed or generate a link), Recurring decimals (`Rec(`)/fraction-to-decimal, more calculus options |
| Display | Scrollable menu with icons, status bar, higher-resolution text rendering |

> **Rule:** if a feature cannot be confirmed from the official manual, mark it `TODO-VERIFY` in code and the issue tracker. Do not guess.

### 2.3 UI / UX requirements

| ID | Requirement |
|---|---|
| U-01 | Calculator body drawn in SVG/CSS: realistic bezel, solar-cell strip, rounded keys, key shadows, shift-yellow and alpha-red labels above keys. |
| U-02 | Key layout identical to the real model: same rows, D-pad (REPLAY) in the same position, large `=` / `AC` / `DEL` keys. |
| U-03 | LCD: monochrome with pixel-grid look for ES models (dot-matrix 31×96-style rendering), hi-res look for CW. Status icons: S, A, M, STO, RCL, STAT, D/R/G, FIX, SCI, Math, ▲▼, Disp. |
| U-04 | Key press animation (key depresses on press, returns on release) **plus click sound on every key press** and haptic vibration on mobile. See section 2.5. |
| U-05 | Fully responsive: calculator scales proportionally on every screen. On phones it fills the screen and looks like a real handheld calculator. On PC it is shown as a realistic, centred, device-sized calculator. See section 2.6. |
| U-06 | Model switcher (3 tabs) that preserves each model's state (memory, history, setup) separately. |
| U-07 | Optional help overlay: hover key to see its SHIFT / ALPHA function. |
| U-08 | Light/dark page background; calculator colours fixed. |
| U-09 | Accessibility: all keys reachable via keyboard focus; ARIA labels describing primary/shift/alpha function; LCD content exposed via `aria-live`. |

### 2.5 Sound and feedback requirements

| ID | Requirement |
|---|---|
| S-01 | Every key press plays a short, realistic plastic "click" sound, with slightly different pitch for number keys, operator keys, and the big `=` / `AC` / `DEL` keys. |
| S-02 | Sound plays on press-down (not on release) so it feels instant. Latency target below 30 ms. |
| S-03 | Use the Web Audio API with pre-decoded audio buffers (small `.mp3`/`.ogg` files, or synthesised clicks). Add tiny random pitch variation (±3 %) so repeated presses don't sound robotic. |
| S-04 | Separate sounds: key click, SHIFT/ALPHA toggle click (softer), error beep (Math ERROR / Syntax ERROR), power ON/OFF tone. |
| S-05 | Sound toggle (speaker icon) outside the calculator body, volume slider, setting saved in `localStorage`. Default: ON. |
| S-06 | Mobile browsers block audio until the first user gesture: unlock the AudioContext on the first tap. Respect the device's silent mode where the browser allows. |
| S-07 | Haptics: `navigator.vibrate(10–15 ms)` on key press where supported (Android). Toggle in the same settings. |
| S-08 | Multi-touch: fast typing and several fingers must each trigger their own click and key event without dropped presses. |

### 2.6 Responsive design requirements (phone and PC)

| ID | Requirement |
|---|---|
| R-01 | Build with SVG/CSS using relative units (`vw`, `vh`, `clamp()`, CSS container queries), so the calculator body keeps the **exact real aspect ratio** of each model at any size. |
| R-02 | **Phone (portrait):** calculator fills the screen width and as much height as fits, with no page scrolling while using it. It must look like holding the real calculator: LCD at top, keys below, same proportions. Safe-area insets respected (notch, home bar). |
| R-03 | **Phone (landscape):** show the calculator scaled to fit the height, centred, with the model switcher in a slim side or top bar. |
| R-04 | **Tablet:** same as phone with larger centred device, max width capped so it does not look stretched. |
| R-05 | **PC / laptop:** calculator shown at realistic size (about 80–90 mm wide equivalent scaled to roughly 360–460 px), centred over a neutral desk-like background, with a soft shadow. User can zoom the device (50–150 %). |
| R-06 | Every key is a large, accurate touch target (at least 44×44 px effective; hit area may be larger than the drawn key). No double-tap zoom (`touch-action: manipulation`), no text selection, no long-press context menu on keys. |
| R-07 | Press feedback works for mouse (`pointerdown`/`pointerup`), touch and keyboard identically (use Pointer Events). |
| R-08 | LCD text scales with the device; the dot-matrix / hi-res look stays crisp on high-DPI screens (render at `devicePixelRatio`). |
| R-09 | No layout shift on rotate or resize; state (expression, memory, mode) is preserved. |
| R-10 | Works as an installable full-screen PWA on phones (no browser bars, with theme colour and splash screen). |
| R-11 | Tested on: iPhone SE size (small), modern iPhone/Android (tall), iPad, 1366×768 laptop, 1920×1080 desktop, ultra-wide. |

### 2.7 Colour and theme requirements (each model must look different)

Each calculator has its own colour theme, matching the real device as closely as possible, drawn with original artwork (no Casio logos or copied graphics). All colours are CSS variables, so a theme is just a set of tokens.

| Part | FX-82ES PLUS (2nd ed.) | FX-991ES PLUS (2nd ed.) | FX-991CW |
|---|---|---|---|
| Body / casing | Dark charcoal | Black with dark-grey faceplate | Dark graphite / near-black |
| Number keys (0–9, `.`, ×10ˣ, Ans, `=`) | Light grey-white | Light grey-white | White / very light grey |
| Operator keys (+ − × ÷) | Dark grey | Dark grey | Dark grey |
| Function keys (sin, log, etc.) | Dark grey-black | Dark grey-black | Dark graphite |
| DEL / AC keys | Orange or warm accent | Orange or warm accent | Accent colour per device |
| D-pad / REPLAY | Silver ring | Silver ring | Silver ring |
| SHIFT label colour | Yellow / gold | Yellow / gold | Yellow / gold |
| ALPHA label colour | Red | Red | Red |
| Solar panel | Dark brown/black strip | Dark brown/black strip | Dark brown/black strip |
| LCD | Greenish-grey monochrome, black pixels | Greenish-grey monochrome, black pixels | Higher-contrast hi-res grey-white |
| Page background (desk) | Neutral dark | Neutral dark | Neutral dark |

Suggested starting tokens (to be tuned against reference photos in Phase 0):

```css
/* FX-82ES PLUS 2nd edition */
--body:#2b2d31; --key-num:#e6e6e2; --key-op:#4a4d52; --key-fn:#33363a;
--key-accent:#e8892b; --shift:#f2c230; --alpha:#d9332b; --lcd:#c8d1b4; --lcd-ink:#1b1f16;

/* FX-991ES PLUS 2nd edition */
--body:#1c1d20; --faceplate:#3a3d42; --key-num:#dcdcd8; --key-op:#44474c; --key-fn:#2a2c30;
--key-accent:#e8892b; --shift:#f2c230; --alpha:#d9332b; --lcd:#c3ccae; --lcd-ink:#161a12;

/* FX-991CW */
--body:#26282d; --key-num:#f0f0ee; --key-op:#3c3f45; --key-fn:#2f3237;
--key-accent:#2fa7a0; --shift:#f2c230; --alpha:#d9332b; --lcd:#e4e8e6; --lcd-ink:#10151a;
```

Rules:
- The three calculators must be instantly distinguishable at a glance (different body tone, key contrast, and accent colour).
- The model switcher tabs preview each model's colour.
- Phase 0 task: collect reference photos of each device and match key shapes, label positions and colours from them.

### 2.4 Non-functional requirements

| ID | Requirement |
|---|---|
| N-01 | No backend needed; static hosting (GitHub Pages / Netlify / Vercel). |
| N-02 | Key response < 50 ms; evaluation < 200 ms for typical expressions (∫ and SOLVE may take longer, show "Calculating…"). |
| N-03 | Offline support via service worker; installable PWA. |
| N-04 | Unit-test coverage ≥ 90 % for the math engine, with a golden test-suite comparing against known results from the real calculators. |
| N-05 | Browser support: latest Chrome, Edge, Firefox, Safari, plus Android Chrome and iOS Safari. |
| N-06 | Persist state (memory, setup, history) in `localStorage` per model. |

---

## 3. Suggested Tech Stack

| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript | Safer state machines and parser |
| UI | React + Vite (or plain Web Components) | Fast, small |
| Rendering of keys/body | SVG + CSS variables | Scales without blur |
| LCD math rendering | Custom canvas renderer, or KaTeX for the 2D layout | Natural display |
| Number engine | `decimal.js` or `big.js` plus a custom `Fraction` / `Surd` / `π-multiple` exact type | Exact vs decimal mode |
| Parser | Hand-written Pratt parser over the key-token stream (not text) | Matches the calculator's token editor |
| Testing | Vitest + Playwright | Engine and UI tests |
| PWA | Workbox | Offline |

---

## 4. Architecture

```
┌────────────────────────────────────────────────┐
│ UI layer: Body, Keypad, LCD, ModelSwitcher     │
└──────────────┬─────────────────────────────────┘
               │ key events (KEY_SIN, KEY_SHIFT…)
┌──────────────▼─────────────────────────────────┐
│ Model definition (per calculator)              │
│  - keymap (primary / shift / alpha)            │
│  - mode list, setup options                    │
│  - enabled functions                           │
└──────────────┬─────────────────────────────────┘
               │
┌──────────────▼─────────────────────────────────┐
│ Core state machine                             │
│  - shift/alpha/hyp state, cursor, insert mode  │
│  - token buffer (expression as a tree/array)   │
│  - history / replay, memories, Ans             │
│  - menu navigation (MODE, SETUP, CONST, CONV)  │
└──────────────┬─────────────────────────────────┘
               │ token stream
┌──────────────▼─────────────────────────────────┐
│ Math engine                                    │
│  - parser (precedence, implied multiplication) │
│  - evaluator (exact Fraction/Surd/π + Decimal) │
│  - modules: stat, complex, matrix, vector,     │
│    base-n, equation, calculus, table, dist     │
│  - formatter (Norm/Fix/Sci/ENG, S⇔D, DMS)      │
└────────────────────────────────────────────────┘
```

**Key idea:** one shared engine and core, plus a small *model config* per calculator. The three versions differ mostly in keymap, enabled modes and LCD style, not in separate codebases.

### Suggested folder structure

```
/src
  /core        state machine, tokens, history, memory
  /engine      parser, evaluator, formatter, number types
  /modules     stat, complex, matrix, vector, basen, equation,
               calculus, table, distribution, spreadsheet
  /models      fx82es.ts, fx991es.ts, fx991cw.ts   (keymaps + features)
  /ui          Calculator, Keypad, Key, Lcd, Menu
  /assets      key artwork (original), fonts, sounds
/tests
  /golden      expected outputs per model (JSON)
  /unit
/public
README.md
```

---

## 5. Behaviours that must match the real device

- **Expression editor, not a text box:** `√(` auto-creates a root template; `▶` exits the template; fractions create numerator/denominator slots.
- **Exact results:** `√8` → `2√2`; `1÷3` → `1/3` (press S⇔D → `0.3333333333`); `sin(30)` in Deg → `1/2`.
- **Implied multiplication priority:** `1÷2π` treats `2π` as a unit; `6÷2(1+2)` follows the device's rule.
- **Ans handling:** pressing an operator at the start auto-inserts `Ans`.
- **Replay:** ▲ recalls last expression for editing; ◀ ▶ jumps to its start or end.
- **Overflow:** results beyond ±9.999999999×10⁹⁹ give Math ERROR; underflow gives 0.
- **Multi-statement `:`** (ALPHA + `:`) supported in COMP on 991 models.
- **CALC / SOLVE variable prompts** show `X=?` and so on exactly as the real device does.

---

## 6. Roadmap

| Phase | Deliverable |
|---|---|
| 0 | Final feature checklist per model from official manuals (resolve all `TODO-VERIFY`). |
| 1 | UI skeleton: body, keypad, LCD for FX-82ES; key events, shift/alpha. |
| 2 | Engine: parser, exact/decimal numbers, COMP mode, setup, formats, errors. |
| 3 | FX-82ES complete: STAT and TABLE, replay, memories. Release **v0.1**. |
| 4 | FX-991ES: CMPLX, BASE-N, EQN, MATRIX, VECTOR, SOLVE/CALC, ∫, d/dx, Σ, constants, conversions. Release **v0.2**. |
| 5 | FX-991CW: HOME menu, Distribution, Spreadsheet, Inequality, Verify, Ratio, Math Box, Periodic Table, hi-res LCD. Release **v0.3**. |
| 6 | PWA, accessibility, performance, golden-test sweep. Release **v1.0**. |

---

## 7. Acceptance Criteria (v1.0)

- [ ] All three calculators render with correct key layout, labels and LCD style.
- [ ] Every function in section 2.2 is implemented or explicitly documented as unsupported.
- [ ] Golden tests (≥ 300 per model, from real-device results) pass.
- [ ] Mouse, touch and keyboard input all work.
- [ ] A click sound plays on every key press (with mute and volume), and haptics work on supported phones.
- [ ] On a phone the calculator fills the screen and looks and feels like the real device in portrait and landscape; on PC it looks like a realistic device at 50–150 % zoom.
- [ ] No page scroll, accidental zoom or text selection while using the calculator on mobile.
- [ ] State persists per model; reset (SHIFT 9) works.
- [ ] Lighthouse: Performance ≥ 90, Accessibility ≥ 90, PWA installable.
- [ ] No Casio trademarks or copied artwork in the repo.

---

## 8. Decisions (agreed for this project)

| Topic | Decision |
|---|---|
| Product type | A **real-calculator simulator**: the goal is that it feels like the physical device, not just gives the right answers. |
| Models | **FX-82ES PLUS 2nd edition**, **FX-991ES PLUS 2nd edition**, **FX-991CW**. |
| Colours | Each model gets its own real-device-style colour theme (section 2.7). |
| Structure | One single-page site, with a model switcher for the three calculators. |
| Sound | **Yes**: realistic click sound on every key, toggle and volume control. |
| Haptics | Yes on supported phones. |
| Responsive | **Full**: phone, tablet and PC. Phone looks like the real handheld calculator. |
| Documentation | This single README.md holds everything: goals, requirements, features per model, UI, sound, responsive rules, architecture, roadmap and acceptance criteria. |
| QR-code on FX-991CW | Stub (shows a share link) in v1.0, real QR later. |
| Hosting | Static hosting (GitHub Pages or Netlify). |

### Remaining notes
1. "2nd edition" applies to the two ES PLUS models. FX-991CW is a single current model, so it is built as-is.
2. Colour hex values above are starting points. They get tuned against reference photos in Phase 0.

---

## 9. Getting Started (once code exists)

```bash
npm install
npm run dev        # local dev server
npm run test       # unit + golden tests
npm run build      # production build
```

## License

MIT (code). Calculator names are used only to describe the behaviour being emulated.
