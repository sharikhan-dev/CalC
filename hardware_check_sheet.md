# Manual Physical Hardware Check Sheet (FX-82ES PLUS / FX-991ES PLUS / FX-991CW)

Because this audit cannot access physical Casio hardware, the following tests are either **UNVERIFIED** (behavior/quirk not uniquely specified in the official manual) or critical hardware boundary checks. Run each step on a real calculator and compare the LCD output.

## FX-82ES PLUS (2nd ed.) (`82es`)

| Check ID | Key Sequence | Input / Setup | Reference Expected | What to Observe on Real LCD |
|---|---|---|---|---|
| `A17_82es` | `1 ÷ 3 × 3 − 1 =` | 1÷3×3−1 (internal guard-digit test) | 0 (confirm on real hardware) | Internal 15-digit vs 23-digit guard-digit rounding behavior in LineIO/DecimalO must be confirmed on physical hardware. |
| `H02_82es` | `Viewport 412×915 DOM pointer-click check` | 412×915 layout geometry (scaled 396.0×833.7px) | Full device fits 412×915 and pointer clicks register on live DOM | Playwright/Chromium is not installed in this container; scaling formula passes mathematically, but live browser pointer events require visual verification. |

## FX-991ES PLUS (2nd ed.) (`991es`)

| Check ID | Key Sequence | Input / Setup | Reference Expected | What to Observe on Real LCD |
|---|---|---|---|---|
| `A17_991es` | `1 ÷ 3 × 3 − 1 =` | 1÷3×3−1 (internal guard-digit test) | 0 (confirm on real hardware) | Internal 15-digit vs 23-digit guard-digit rounding behavior in LineIO/DecimalO must be confirmed on physical hardware. |
| `H02_991es` | `Viewport 412×915 DOM pointer-click check` | 412×915 layout geometry (scaled 396.0×833.7px) | Full device fits 412×915 and pointer clicks register on live DOM | Playwright/Chromium is not installed in this container; scaling formula passes mathematically, but live browser pointer events require visual verification. |

## FX-991CW (ClassWiz) (`991cw`)

| Check ID | Key Sequence | Input / Setup | Reference Expected | What to Observe on Real LCD |
|---|---|---|---|---|
| `A17_991cw` | `1 ÷ 3 × 3 − 1 EXE` | 1÷3×3−1 (internal guard-digit test) | 0 (confirm on real hardware) | Internal 15-digit vs 23-digit guard-digit rounding behavior in LineIO/DecimalO must be confirmed on physical hardware. |
| `H02_991cw` | `Viewport 412×915 DOM pointer-click check` | 412×915 layout geometry (scaled 396.0×833.7px) | Full device fits 412×915 and pointer clicks register on live DOM | Playwright/Chromium is not installed in this container; scaling formula passes mathematically, but live browser pointer events require visual verification. |
