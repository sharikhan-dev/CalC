# Verification Checklist (`TODO-VERIFY`)

All behaviors, key legends, menu orderings, and display details below are marked `TODO-VERIFY` in code and model JSON files until confirmed directly against the official manuals or reference hardware photos supplied in model-specific prompts.

## Reference Manuals
- **FX-82ES PLUS (2nd ed.)**: https://support.casio.com/global/en/calc/manual/fx-82ESPLUS_85ESPLUS_95ESPLUS_350ESPLUS_en/before_using_calculator/
- **FX-991ES PLUS (2nd ed.)**: https://support.casio.com/global/en/calc/manual/fx-570ESPLUS_991ESPLUS_en/before_using_calculator/
- **FX-991CW**: https://support.casio.com/global/en/calc/manual/fx-570CW_991CW_en/

## Shared Foundation Items
- [ ] `TODO-VERIFY`: Exact physical corner radii and bezel proportions (currently modeled on 77 × 162 mm ≈ 0.475 aspect ratio at 380 × 800 design units).
- [ ] `TODO-VERIFY`: Exact LCD pixel-grid dimensions (ES dot-matrix 31×96 / 63×192 CW) and exact annunciator icon order across all 3 models.
- [ ] `TODO-VERIFY`: Exact stack depth limit for `Stack ERROR` (currently 64 levels in parser) and expression byte buffer limit (~150 bytes).
- [ ] `TODO-VERIFY`: Complete error message wording table per model (e.g., `Math ERROR`, `Syntax ERROR`, `Stack ERROR`, `Argument ERROR`, `Dimension ERROR`, `Can't Solve`, `Range ERROR`, `Circular ERROR`).

## Model-Specific Items (Pending Model Prompts)
### `fx82es` (SCI-CALC 82ES PLUS 2nd edition)
- [x] **Verified (Official Spec Page)**: 252 functions, Natural-V.P.A.M. 10+2 digits, 161.5 × 77 × 13.8 mm, battery-powered only (**1 × AAA / R03**, NO solar panel), Prime Factorization (`FACT`), `RanInt#`, 9 variables (`A–F, X, Y, M`), `COMP` / `STAT` / `TABLE` modes (max 30 rows in `TABLE`).
- [x] **Verified (Official Manual)**: `MODE` = `1:COMP, 2:STAT, 3:TABLE`; `SETUP` Page 1 = `1:MthIO (1:MathO, 2:LineO), 2:LineIO, 3:Deg, 4:Rad, 5:Gra, 6:Fix, 7:Sci, 8:Norm`; Page 2 = `1:ab/c, 2:d/c, 3:STAT (1:ON, 2:OFF), 4:Disp (1:Dot, 2:Comma)`; Error table = `Math ERROR`, `Syntax ERROR`, `Stack ERROR`, `Argument ERROR`, `Range ERROR` with `[AC]:Cancel` and `[◀][▶]:Goto`.
- [ ] `TODO-VERIFY`: Exact dot-matrix resolution (provisional `96 × 31` pixels).
- [ ] `TODO-VERIFY`: Exact charcoal body and warm DEL/AC plastic color hex shades against physical hardware photos.
- [ ] `TODO-VERIFY`: Exact top-row flanking REPLAY key positions (`Abs`, `x³`, `log□`) on 2nd edition vs `SHIFT+hyp` sub-revision layout.

### `fx991es` (SCI-CALC 991ES PLUS 2nd edition)
- [x] **Verified (Official Spec Page)**: 417 functions, Natural-V.P.A.M. 10+2 digits, Solar + Battery (Two Way Power) with solar panel above LCD, non-programmable, non-graphing, 40 scientific constants (01–40), 40 metric conversions (01–40), MATRIX up to 3×3, VECTOR 2D/3D, EQN (2 & 3 unknowns linear, quadratic & cubic), BASE-N (16-bit BIN / 32-bit OCT/DEC/HEX + `and/or/xor/xnor/Not/Neg`), CMPLX (`arg/Conjg/▸r∠θ/▸a+bi`), calculus (`∫dx`, `d/dx`, `Σ`, `CALC`, `SOLVE`).
- [x] **Verified (Official Manual)**: `MODE` order = `1:COMP, 2:CMPLX, 3:STAT, 4:BASE-N, 5:EQN, 6:MATRIX, 7:TABLE, 8:VECTOR`; Error table = `Math ERROR`, `Syntax ERROR`, `Stack ERROR`, `Argument ERROR`, `Dimension ERROR`, `Variable ERROR`, `Can't Solve`, `Time Out`, `Range ERROR`.
- [ ] `TODO-VERIFY`: Exact dot-matrix resolution (provisional `96 × 31` pixels) and exact black/dark-grey faceplate hex shades against reference photos.
- [ ] `TODO-VERIFY`: Exact placement of `FACT` (`SHIFT+°′″`) and `PreAns` (`ALPHA+Ans`) on 2nd edition FX-991ES PLUS vs regional FX-991ES PLUS C variants.
- [ ] `TODO-VERIFY`: Exact CODATA revision year for all 40 scientific constant values (`constants.ts` uses modern CODATA 2018 values).

### `fx991cw` (SCI-CALC 991CW ClassWiz)
- [x] **Verified (Official Spec Page & Manual)**: 540+ functions, high-resolution **192 × 63** 4-gradation greyscale Natural Textbook Display, 10+2 digits, Solar + Battery (LR44) with solar panel above LCD, non-programmable, non-graphing.
- [x] **Verified (Official Manual — HOME Apps)**: Exact **13 apps** in the FX-991CW HOME app launcher: `Calculate`, `Statistics`, `Distribution`, `Spreadsheet` (5 cols A–E × 45 rows, 1,700-byte limit), `Table`, `Equation` (2–4 unknowns / deg 2–4), `Inequality` (deg 2–4), `Complex`, `Base-N`, `Matrix` (up to 4×4, MatA–MatD), `Vector` (VctA–VctD), `Ratio`, and `Math Box` (Dice Roll 1–3 dice, Coin Toss 1–3 coins). Periodic Table and standalone Verify apps are NOT in the FX-991CW HOME launcher.
- [x] **Verified (Official Manual — SETTINGS & I/O Formats)**: Top-level SETTINGS hierarchy = `Calc Settings`, `System Settings`, `Reset`, `Get Started`. Input/Output formats in `Calc Settings -> Input/Output` = `MathI/MathO`, `MathI/DecimalO`, `LineI/LineO`, `LineI/DecimalO`.
- [x] **Verified (Official Manual — Error Wording)**: `Syntax ERROR`, `Math ERROR`, `Stack ERROR`, `Argument ERROR`, `Dimension ERROR`, `Variable ERROR`, `Cannot Solve` (differs from ES `Can't Solve`), `Time Out`, `Range ERROR`, `Circular ERROR`, `Memory ERROR`.
- [ ] `TODO-VERIFY`: Exact physical dark-graphite body, white keycap, and teal `DEL`/`AC` plastic hex shades against physical hardware photos.
- [ ] `TODO-VERIFY`: Exact secondary SHIFT legends and presence/placement of an `ALPHA` modifier key on the FX-991CW keypad (`K_ALPHA` and unconfirmed SHIFT legends are flagged `todoVerify: true` in `src/models/fx991cw/keypad.json`).
- [ ] `TODO-VERIFY`: Additional Math Box sub-modules (Number Line / Circle) available on later regional ClassWiz CW firmware revisions and exact Casio QR binary payload format (currently implemented as a shareable `#/991cw?...` link).

