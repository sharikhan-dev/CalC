import React from 'react';
import type { CursorPos, ExactResult, ExprNode, SetupConfig, SlotStep } from '../core/types';
import { formatBaseN, formatDecimalValue, formatDMS } from '../engine/formatter';

interface ExprProps {
  nodes: ExprNode[];
  cursor?: CursorPos;
  currentPath?: SlotStep[];
  showCursor?: boolean;
  overwrite?: boolean;
  isSub?: boolean;
}

function pathsEqual(a: SlotStep[], b: SlotStep[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].nodeIndex !== b[i].nodeIndex || a[i].slotIndex !== b[i].slotIndex) return false;
  }
  return true;
}

const CursorCaret: React.FC<{ overwrite?: boolean }> = ({ overwrite }) => (
  <span
    aria-hidden="true"
    className={`lcd-cursor inline-block align-middle ${
      overwrite ? 'w-[7px] h-[1.05em] bg-current opacity-70 -mr-[7px]' : 'w-[1.8px] h-[1.15em] bg-current mx-[0.5px]'
    }`}
  />
);

export const MathExprRenderer: React.FC<ExprProps> = ({
  nodes,
  cursor,
  currentPath = [],
  showCursor = false,
  overwrite = false,
  isSub = false,
}) => {
  const isActiveSlot = showCursor && cursor !== undefined && pathsEqual(cursor.path, currentPath);

  if (nodes.length === 0) {
    if (currentPath.length > 0) {
      // Empty template slot box □
      return (
        <span
          className={`inline-flex items-center justify-center min-w-[0.75em] h-[1.05em] border border-dashed border-current/60 rounded-[1px] px-[1px] ${
            isActiveSlot ? 'bg-current/15 border-solid border-current' : ''
          }`}
        >
          {isActiveSlot ? <CursorCaret overwrite={overwrite} /> : '\u200B'}
        </span>
      );
    }
    return isActiveSlot ? <CursorCaret overwrite={overwrite} /> : <span>&nbsp;</span>;
  }

  return (
    <span className={`inline-flex items-center flex-wrap leading-none ${isSub ? 'text-[0.78em]' : ''}`}>
      {nodes.map((node, idx) => {
        const beforeCursor = isActiveSlot && cursor!.offset === idx;
        return (
          <React.Fragment key={idx}>
            {beforeCursor && <CursorCaret overwrite={overwrite} />}
            <SingleNode
              node={node}
              nodeIndex={idx}
              cursor={cursor}
              currentPath={currentPath}
              showCursor={showCursor}
              overwrite={overwrite}
            />
          </React.Fragment>
        );
      })}
      {isActiveSlot && cursor!.offset === nodes.length && <CursorCaret overwrite={overwrite} />}
    </span>
  );
};

const SingleNode: React.FC<{
  node: ExprNode;
  nodeIndex: number;
  cursor?: CursorPos;
  currentPath: SlotStep[];
  showCursor: boolean;
  overwrite: boolean;
}> = ({ node, nodeIndex, cursor, currentPath, showCursor, overwrite }) => {
  const renderSlot = (slotIdx: number, sub = true) => (
    <MathExprRenderer
      nodes={(node as { slots: ExprNode[][] }).slots[slotIdx]}
      cursor={cursor}
      currentPath={[...currentPath, { nodeIndex, slotIndex: slotIdx }]}
      showCursor={showCursor}
      overwrite={overwrite}
      isSub={sub}
    />
  );

  switch (node.kind) {
    case 'char':
      if (node.value === 'E') {
        return <span className="text-[0.78em] mx-[1px] tracking-tighter">×10</span>;
      }
      if (node.value === '²' || node.value === '³' || node.value === '⁻¹') {
        return <sup className="text-[0.68em] -top-[0.45em] relative font-semibold">{node.value === '²' ? '2' : node.value === '³' ? '3' : '−1'}</sup>;
      }
      if (node.value === 'P' || node.value === 'C') {
        return <span className="text-[0.82em] font-bold mx-[1px]">{node.value}</span>;
      }
      return <span className="whitespace-pre">{node.value}</span>;

    case 'const':
      return <span className="mx-[0.5px] font-medium">{node.display}</span>;

    case 'func':
      return <span className="tracking-tight">{node.display}</span>;

    case 'frac':
      return (
        <span className="inline-flex flex-col items-center align-middle mx-[2px] leading-tight">
          <span className="px-[3px] pb-[1px] border-b-[1.5px] border-current min-w-[0.9em] text-center">
            {renderSlot(0)}
          </span>
          <span className="px-[3px] pt-[1.5px] min-w-[0.9em] text-center">
            {renderSlot(1)}
          </span>
        </span>
      );

    case 'mixed_frac':
      return (
        <span className="inline-flex items-center align-middle mx-[2px]">
          <span className="mr-[2px]">{renderSlot(0, false)}</span>
          <span className="inline-flex flex-col items-center leading-tight">
            <span className="px-[2px] pb-[1px] border-b-[1.4px] border-current">{renderSlot(1)}</span>
            <span className="px-[2px] pt-[1px]">{renderSlot(2)}</span>
          </span>
        </span>
      );

    case 'sqrt':
      return (
        <span className="inline-flex items-stretch align-middle mx-[1px]">
          <span className="text-[1.12em] leading-none font-normal mr-[0.5px] -mt-[1px]">√</span>
          <span className="border-t-[1.4px] border-current pt-[1.5px] px-[2px] inline-flex items-center">
            {renderSlot(0, false)}
          </span>
        </span>
      );

    case 'cbrt':
      return (
        <span className="inline-flex items-stretch align-middle mx-[1px]">
          <span className="text-[0.58em] self-start -mr-[2px] mt-[0px] font-bold">3</span>
          <span className="text-[1.12em] leading-none mr-[0.5px] -mt-[1px]">√</span>
          <span className="border-t-[1.4px] border-current pt-[1.5px] px-[2px] inline-flex items-center">
            {renderSlot(0, false)}
          </span>
        </span>
      );

    case 'nroot':
      return (
        <span className="inline-flex items-stretch align-middle mx-[1px]">
          <span className="text-[0.65em] self-start mr-[0.5px] -mt-[2px]">{renderSlot(0)}</span>
          <span className="text-[1.12em] leading-none mr-[0.5px] -mt-[1px]">√</span>
          <span className="border-t-[1.4px] border-current pt-[1.5px] px-[2px] inline-flex items-center">
            {renderSlot(1, false)}
          </span>
        </span>
      );

    case 'pow':
      return (
        <span className="inline-flex align-top -mt-[0.55em] ml-[0.5px] text-[0.72em]">
          {renderSlot(0)}
        </span>
      );

    case 'pow10':
      return (
        <span className="inline-flex items-baseline mx-[1px]">
          <span>10</span>
          <span className="-mt-[0.55em] self-start text-[0.72em]">{renderSlot(0)}</span>
        </span>
      );

    case 'powe':
      return (
        <span className="inline-flex items-baseline mx-[1px]">
          <span className="italic">e</span>
          <span className="-mt-[0.55em] self-start text-[0.72em]">{renderSlot(0)}</span>
        </span>
      );

    case 'logbase':
      return (
        <span className="inline-flex items-baseline mx-[1px]">
          <span>log</span>
          <span className="text-[0.68em] translate-y-[0.28em] mx-[1px]">{renderSlot(0)}</span>
          <span>(</span>
          {renderSlot(1, false)}
          <span>)</span>
        </span>
      );

    case 'abs':
      return (
        <span className="inline-flex items-center mx-[1px]">
          <span className="border-l-[1.5px] border-r-[1.5px] border-current px-[3px] py-[0.5px]">
            {renderSlot(0, false)}
          </span>
        </span>
      );

    case 'integral':
      return (
        <span className="inline-flex items-center align-middle mx-[2px]">
          <span className="inline-flex items-center">
            <span className="text-[1.4em] leading-none font-serif">∫</span>
            <span className="inline-flex flex-col justify-between text-[0.62em] leading-none -ml-[1px] mr-[2px] gap-[3px]">
              <span>{renderSlot(2)}</span>
              <span>{renderSlot(1)}</span>
            </span>
          </span>
          <span>(</span>
          {renderSlot(0, false)}
          <span>)dx</span>
        </span>
      );

    case 'deriv':
      return (
        <span className="inline-flex items-center align-middle mx-[2px]">
          <span className="inline-flex flex-col items-center text-[0.65em] leading-none mr-[2px]">
            <span className="border-b border-current px-[1px]">d</span>
            <span>dx</span>
          </span>
          <span>(</span>
          {renderSlot(0, false)}
          <span>)|</span>
          <span className="text-[0.65em] self-end ml-[1px]">x={renderSlot(1)}</span>
        </span>
      );

    case 'sum':
      return (
        <span className="inline-flex items-center align-middle mx-[2px]">
          <span className="inline-flex flex-col items-center leading-none mr-[2px]">
            <span className="text-[0.6em]">{renderSlot(2)}</span>
            <span className="text-[1.25em] leading-none">Σ</span>
            <span className="text-[0.58em]">x={renderSlot(1)}</span>
          </span>
          <span>(</span>
          {renderSlot(0, false)}
          <span>)</span>
        </span>
      );
  }
};

// ================= EXACT 2D RESULT RENDERER =================

interface ResultRendererProps {
  result: ExactResult;
  setup: SetupConfig;
  forceDecimal: boolean;
  forceMixed: boolean;
  forceDMS: boolean;
  engShift: number;
}

export const ExactResultRenderer: React.FC<ResultRendererProps> = ({
  result,
  setup,
  forceDecimal,
  forceMixed,
  forceDMS,
  engShift,
}) => {
  if (result.kind === 'text' || result.kind === 'boolean') {
    return <span className="font-bold tracking-wide">{result.text}</span>;
  }

  if (result.kind === 'basen' && result.baseMode) {
    return (
      <span className="inline-flex items-baseline gap-1.5">
        <span className="text-[0.55em] font-bold opacity-70">{result.baseMode}</span>
        <span className="tracking-wider">{formatBaseN(result.baseVal ?? result.numeric, result.baseMode)}</span>
      </span>
    );
  }

  if (forceDMS || result.kind === 'dms') {
    return <span>{formatDMS(result.numeric)}</span>;
  }

  if (result.kind === 'fact' && result.factors) {
    return (
      <span className="inline-flex items-baseline flex-wrap justify-end">
        {result.factors.map((f, i) => (
          <React.Fragment key={f.prime}>
            {i > 0 && <span className="mx-[1px]">×</span>}
            <span>{f.prime}</span>
            {f.exp > 1 && <sup className="text-[0.65em] -top-[0.4em] relative font-bold">{f.exp}</sup>}
          </React.Fragment>
        ))}
      </span>
    );
  }

  if (result.kind === 'complex' && result.complex) {
    const { re, im } = result.complex;
    if (setup.complexOutput === 'r<theta') {
      const r = Math.hypot(re, im);
      let theta = Math.atan2(im, re);
      if (setup.angleUnit === 'DEG') theta = (theta * 180) / Math.PI;
      else if (setup.angleUnit === 'GRA') theta = (theta * 200) / Math.PI;
      const rf = formatDecimalValue(r, setup);
      const tf = formatDecimalValue(theta, setup);
      return (
        <span>
          {rf.mantissa}∠{tf.mantissa}
        </span>
      );
    }
    const rClean = Math.abs(re) < 1e-12 ? 0 : re;
    const iClean = Math.abs(im) < 1e-12 ? 0 : im;
    const rStr = formatDecimalValue(rClean, setup).mantissa;
    const iStr = formatDecimalValue(Math.abs(iClean), setup).mantissa;
    if (iClean === 0) return <span>{rStr}</span>;
    if (rClean === 0) return <span>{iClean < 0 ? '−' : ''}{Math.abs(iClean) === 1 ? '' : iStr}i</span>;
    return (
      <span>
        {rStr}
        {iClean < 0 ? '−' : '+'}
        {Math.abs(iClean) === 1 ? '' : iStr}i
      </span>
    );
  }

  // Exact Fraction 2D display
  if (!forceDecimal && result.kind === 'rational' && result.num !== undefined && result.den !== undefined && result.den > 1) {
    const useMixed = forceMixed || setup.fractionFormat === 'ab/c';
    if (useMixed && Math.abs(result.num) > result.den) {
      const whole = Math.trunc(result.num / result.den);
      const rem = Math.abs(result.num % result.den);
      return (
        <span className="inline-flex items-center">
          <span className="mr-[3px]">{whole < 0 ? `−${Math.abs(whole)}` : whole}</span>
          <span className="inline-flex flex-col items-center text-[0.72em] leading-none">
            <span className="border-b-[1.5px] border-current px-[3px] pb-[1px]">{rem}</span>
            <span className="px-[3px] pt-[1.5px]">{result.den}</span>
          </span>
        </span>
      );
    }
    const neg = result.num < 0;
    return (
      <span className="inline-flex items-center">
        {neg && <span className="mr-[2px]">−</span>}
        <span className="inline-flex flex-col items-center text-[0.78em] leading-none">
          <span className="border-b-[1.6px] border-current px-[4px] pb-[1.5px]">{Math.abs(result.num)}</span>
          <span className="px-[4px] pt-[2px]">{result.den}</span>
        </span>
      </span>
    );
  }

  // Exact Pi multiple 2D display
  if (!forceDecimal && result.kind === 'pi' && result.piNum !== undefined && result.piDen !== undefined) {
    const neg = result.piNum < 0;
    const absN = Math.abs(result.piNum);
    const top = `${absN === 1 ? '' : absN}π`;
    if (result.piDen === 1) {
      return <span>{neg ? '−' : ''}{top}</span>;
    }
    return (
      <span className="inline-flex items-center">
        {neg && <span className="mr-[2px]">−</span>}
        <span className="inline-flex flex-col items-center text-[0.78em] leading-none">
          <span className="border-b-[1.6px] border-current px-[4px] pb-[1.5px]">{top}</span>
          <span className="px-[4px] pt-[2px]">{result.piDen}</span>
        </span>
      </span>
    );
  }

  // Exact Surd 2D display (e.g. 2√2, √3/2, (√6+√2)/4)
  if (!forceDecimal && result.kind === 'surd' && result.surdTerms) {
    const den = result.surdDen ?? 1;
    const content = (
      <span className="inline-flex items-center">
        {result.surdTerms.map((t, idx) => {
          const sign = t.coeff < 0 ? '−' : idx > 0 ? '+' : '';
          const absC = Math.abs(t.coeff);
          return (
            <React.Fragment key={idx}>
              {sign && <span className="mx-[1px]">{sign}</span>}
              {t.rad === 1 ? (
                <span>{absC}</span>
              ) : (
                <span className="inline-flex items-stretch">
                  {absC !== 1 && <span>{absC}</span>}
                  <span className="leading-none">√</span>
                  <span className="border-t-[1.4px] border-current pt-[1px] px-[1.5px] leading-none">
                    {t.rad}
                  </span>
                </span>
              )}
            </React.Fragment>
          );
        })}
      </span>
    );

    if (den > 1) {
      return (
        <span className="inline-flex flex-col items-center text-[0.78em] leading-none">
          <span className="border-b-[1.6px] border-current px-[4px] pb-[2px]">{content}</span>
          <span className="px-[4px] pt-[2px]">{den}</span>
        </span>
      );
    }
    return content;
  }

  // Decimal / Sci / ENG formatted output
  const fmt = formatDecimalValue(result.numeric, setup, engShift);
  return (
    <span className="inline-flex items-baseline tabular-nums">
      <span>{fmt.mantissa.replace('-', '−')}</span>
      {fmt.engSuffix && <span className="ml-[2px] font-bold">{fmt.engSuffix}</span>}
      {fmt.exponent && (
        <span className="inline-flex items-baseline ml-[1px]">
          <span className="text-[0.65em] tracking-tighter">×10</span>
          <sup className="text-[0.62em] -top-[0.45em] relative font-semibold">
            {fmt.exponent.replace('-', '−')}
          </sup>
        </span>
      )}
    </span>
  );
};
