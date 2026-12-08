import type { CursorPos, ExprNode, SlotStep } from './types';

export function isTemplateNode(node: ExprNode): node is Exclude<ExprNode, { kind: 'char' | 'const' | 'func' }> {
  return 'slots' in node;
}

export function cloneNodes(nodes: ExprNode[]): ExprNode[] {
  return JSON.parse(JSON.stringify(nodes));
}

export function getSlotAtPath(root: ExprNode[], path: SlotStep[]): ExprNode[] | null {
  let current = root;
  for (const step of path) {
    const node = current[step.nodeIndex];
    if (!node || !isTemplateNode(node)) return null;
    const slot = (node.slots as ExprNode[][])[step.slotIndex];
    if (!slot) return null;
    current = slot;
  }
  return current;
}

export function insertNodesAtCursor(
  root: ExprNode[],
  cursor: CursorPos,
  nodesToInsert: ExprNode[],
  overwrite = false
): { expr: ExprNode[]; cursor: CursorPos } {
  const next = cloneNodes(root);
  const slot = getSlotAtPath(next, cursor.path);
  if (!slot) {
    next.push(...nodesToInsert);
    return { expr: next, cursor: { path: [], offset: next.length } };
  }

  const delCount = overwrite && cursor.offset < slot.length && nodesToInsert.length === 1 && !isTemplateNode(nodesToInsert[0]) ? 1 : 0;
  slot.splice(cursor.offset, delCount, ...nodesToInsert);

  // If inserting a template node, move cursor directly into its first empty slot (or slot 0)
  if (nodesToInsert.length === 1 && isTemplateNode(nodesToInsert[0])) {
    const insertedIdx = cursor.offset;
    const slots = nodesToInsert[0].slots as ExprNode[][];
    // Find first empty slot (e.g., if numerator was auto-populated, jump into denominator!)
    let targetSlot = 0;
    for (let i = 0; i < slots.length; i++) {
      if (slots[i].length === 0) {
        targetSlot = i;
        break;
      }
    }
    return {
      expr: next,
      cursor: {
        path: [...cursor.path, { nodeIndex: insertedIdx, slotIndex: targetSlot }],
        offset: slots[targetSlot].length,
      },
    };
  }

  return {
    expr: next,
    cursor: {
      path: cursor.path,
      offset: cursor.offset + nodesToInsert.length,
    },
  };
}

/**
 * Grab immediately preceding atom (number digits or constant or parenthesized group)
 * so pressing a/b right after typing "23" automatically puts "23" in the numerator!
 */
export function extractPrecedingAtom(
  root: ExprNode[],
  cursor: CursorPos
): { expr: ExprNode[]; cursor: CursorPos; extracted: ExprNode[] } {
  const next = cloneNodes(root);
  const slot = getSlotAtPath(next, cursor.path);
  if (!slot || cursor.offset === 0) {
    return { expr: next, cursor, extracted: [] };
  }

  let start = cursor.offset - 1;
  const last = slot[start];

  if (last.kind === 'char' && /^[0-9.]$/.test(last.value)) {
    while (start > 0) {
      const prev = slot[start - 1];
      if (prev.kind === 'char' && /^[0-9.]$/.test(prev.value)) {
        start--;
      } else {
        break;
      }
    }
  } else if (last.kind === 'char' && last.value === ')') {
    let depth = 1;
    while (start > 0 && depth > 0) {
      start--;
      const n = slot[start];
      if (n.kind === 'char' && n.value === ')') depth++;
      else if ((n.kind === 'char' && n.value === '(') || n.kind === 'func') depth--;
    }
  } else if (last.kind === 'char' && /^[+\-×÷,:=]$/.test(last.value)) {
    return { expr: next, cursor, extracted: [] };
  }

  const extracted = slot.splice(start, cursor.offset - start);
  return {
    expr: next,
    cursor: { path: cursor.path, offset: start },
    extracted,
  };
}

export function deleteAtCursor(
  root: ExprNode[],
  cursor: CursorPos
): { expr: ExprNode[]; cursor: CursorPos } {
  const next = cloneNodes(root);
  const slot = getSlotAtPath(next, cursor.path);
  if (!slot) return { expr: next, cursor };

  if (cursor.offset > 0) {
    const prevNode = slot[cursor.offset - 1];
    if (isTemplateNode(prevNode)) {
      const slots = prevNode.slots as ExprNode[][];
      const allEmpty = slots.every((s) => s.length === 0);
      if (!allEmpty) {
        // Step inside the last slot instead of nuking the entire template immediately
        const lastSlotIdx = slots.length - 1;
        return {
          expr: next,
          cursor: {
            path: [...cursor.path, { nodeIndex: cursor.offset - 1, slotIndex: lastSlotIdx }],
            offset: slots[lastSlotIdx].length,
          },
        };
      }
    }
    slot.splice(cursor.offset - 1, 1);
    return {
      expr: next,
      cursor: { path: cursor.path, offset: cursor.offset - 1 },
    };
  }

  // Offset is 0 inside a template slot: unwrap template or move to previous slot
  if (cursor.path.length > 0) {
    const parentPath = cursor.path.slice(0, -1);
    const step = cursor.path[cursor.path.length - 1];
    const parentSlot = getSlotAtPath(next, parentPath);
    if (!parentSlot) return { expr: next, cursor };
    const templateNode = parentSlot[step.nodeIndex];
    if (templateNode && isTemplateNode(templateNode)) {
      const slots = templateNode.slots as ExprNode[][];
      if (step.slotIndex > 0) {
        return {
          expr: next,
          cursor: {
            path: [...parentPath, { nodeIndex: step.nodeIndex, slotIndex: step.slotIndex - 1 }],
            offset: slots[step.slotIndex - 1].length,
          },
        };
      }
      // At slot 0, offset 0: unwrap the template and keep its slot 0 contents in place
      const kept = slots[0];
      parentSlot.splice(step.nodeIndex, 1, ...kept);
      return {
        expr: next,
        cursor: { path: parentPath, offset: step.nodeIndex },
      };
    }
  }

  return { expr: next, cursor };
}

export function moveCursorRight(root: ExprNode[], cursor: CursorPos): CursorPos {
  const slot = getSlotAtPath(root, cursor.path);
  if (!slot) return { path: [], offset: root.length };

  if (cursor.offset < slot.length) {
    const node = slot[cursor.offset];
    if (isTemplateNode(node)) {
      return {
        path: [...cursor.path, { nodeIndex: cursor.offset, slotIndex: 0 }],
        offset: 0,
      };
    }
    return { path: cursor.path, offset: cursor.offset + 1 };
  }

  // End of current slot -> try next slot or exit template
  if (cursor.path.length > 0) {
    const parentPath = cursor.path.slice(0, -1);
    const step = cursor.path[cursor.path.length - 1];
    const parentSlot = getSlotAtPath(root, parentPath);
    if (parentSlot) {
      const templateNode = parentSlot[step.nodeIndex];
      if (templateNode && isTemplateNode(templateNode)) {
        const slots = templateNode.slots as ExprNode[][];
        if (step.slotIndex + 1 < slots.length) {
          return {
            path: [...parentPath, { nodeIndex: step.nodeIndex, slotIndex: step.slotIndex + 1 }],
            offset: 0,
          };
        }
        return { path: parentPath, offset: step.nodeIndex + 1 };
      }
    }
  }

  // Wrap around from end to start just like real Casio
  return { path: [], offset: 0 };
}

export function moveCursorLeft(root: ExprNode[], cursor: CursorPos): CursorPos {
  const slot = getSlotAtPath(root, cursor.path);
  if (!slot) return { path: [], offset: 0 };

  if (cursor.offset > 0) {
    const prevNode = slot[cursor.offset - 1];
    if (isTemplateNode(prevNode)) {
      const slots = prevNode.slots as ExprNode[][];
      const lastSlotIdx = slots.length - 1;
      return {
        path: [...cursor.path, { nodeIndex: cursor.offset - 1, slotIndex: lastSlotIdx }],
        offset: slots[lastSlotIdx].length,
      };
    }
    return { path: cursor.path, offset: cursor.offset - 1 };
  }

  // Start of current slot -> try previous slot or exit before template
  if (cursor.path.length > 0) {
    const parentPath = cursor.path.slice(0, -1);
    const step = cursor.path[cursor.path.length - 1];
    const parentSlot = getSlotAtPath(root, parentPath);
    if (parentSlot) {
      const templateNode = parentSlot[step.nodeIndex];
      if (templateNode && isTemplateNode(templateNode)) {
        const slots = templateNode.slots as ExprNode[][];
        if (step.slotIndex > 0) {
          return {
            path: [...parentPath, { nodeIndex: step.nodeIndex, slotIndex: step.slotIndex - 1 }],
            offset: slots[step.slotIndex - 1].length,
          };
        }
        return { path: parentPath, offset: step.nodeIndex };
      }
    }
  }

  // Wrap around from start to end just like real Casio
  return { path: [], offset: root.length };
}

export function moveCursorVertical(
  root: ExprNode[],
  cursor: CursorPos,
  dir: 'up' | 'down'
): CursorPos | null {
  // Check if cursor is inside a vertical template (frac, integral, sum, mixed_frac)
  for (let depth = cursor.path.length - 1; depth >= 0; depth--) {
    const step = cursor.path[depth];
    const parentPath = cursor.path.slice(0, depth);
    const parentSlot = getSlotAtPath(root, parentPath);
    if (!parentSlot) continue;
    const node = parentSlot[step.nodeIndex];
    if (!node || !isTemplateNode(node)) continue;

    if (node.kind === 'frac') {
      if (dir === 'down' && step.slotIndex === 0) {
        return {
          path: [...parentPath, { nodeIndex: step.nodeIndex, slotIndex: 1 }],
          offset: Math.min(cursor.offset, node.slots[1].length),
        };
      }
      if (dir === 'up' && step.slotIndex === 1) {
        return {
          path: [...parentPath, { nodeIndex: step.nodeIndex, slotIndex: 0 }],
          offset: Math.min(cursor.offset, node.slots[0].length),
        };
      }
    }
    if (node.kind === 'mixed_frac') {
      if (dir === 'down' && step.slotIndex === 1) {
        return {
          path: [...parentPath, { nodeIndex: step.nodeIndex, slotIndex: 2 }],
          offset: Math.min(cursor.offset, node.slots[2].length),
        };
      }
      if (dir === 'up' && step.slotIndex === 2) {
        return {
          path: [...parentPath, { nodeIndex: step.nodeIndex, slotIndex: 1 }],
          offset: Math.min(cursor.offset, node.slots[1].length),
        };
      }
    }
    if (node.kind === 'integral' || node.kind === 'sum') {
      if (dir === 'up' && step.slotIndex === 1) {
        return {
          path: [...parentPath, { nodeIndex: step.nodeIndex, slotIndex: 2 }],
          offset: node.slots[2].length,
        };
      }
      if (dir === 'down' && step.slotIndex === 2) {
        return {
          path: [...parentPath, { nodeIndex: step.nodeIndex, slotIndex: 1 }],
          offset: node.slots[1].length,
        };
      }
    }
  }
  return null;
}

export function exprToPlainString(nodes: ExprNode[]): string {
  return nodes
    .map((n) => {
      switch (n.kind) {
        case 'char':
          return n.value;
        case 'const':
          return n.display;
        case 'func':
          return n.display;
        case 'frac':
          return `(${exprToPlainString(n.slots[0])})/(${exprToPlainString(n.slots[1])})`;
        case 'mixed_frac':
          return `(${exprToPlainString(n.slots[0])}+${exprToPlainString(n.slots[1])}/${exprToPlainString(n.slots[2])})`;
        case 'sqrt':
          return `√(${exprToPlainString(n.slots[0])})`;
        case 'cbrt':
          return `∛(${exprToPlainString(n.slots[0])})`;
        case 'nroot':
          return `${exprToPlainString(n.slots[0])}√(${exprToPlainString(n.slots[1])})`;
        case 'pow':
          return `^(${exprToPlainString(n.slots[0])})`;
        case 'pow10':
          return `10^(${exprToPlainString(n.slots[0])})`;
        case 'powe':
          return `e^(${exprToPlainString(n.slots[0])})`;
        case 'logbase':
          return `log_${exprToPlainString(n.slots[0])}(${exprToPlainString(n.slots[1])})`;
        case 'abs':
          return `|${exprToPlainString(n.slots[0])}|`;
        case 'integral':
          return `∫(${exprToPlainString(n.slots[0])},${exprToPlainString(n.slots[1])},${exprToPlainString(n.slots[2])})`;
        case 'deriv':
          return `d/dx(${exprToPlainString(n.slots[0])},${exprToPlainString(n.slots[1])})`;
        case 'sum':
          return `Σ(${exprToPlainString(n.slots[0])},${exprToPlainString(n.slots[1])},${exprToPlainString(n.slots[2])})`;
      }
    })
    .join('');
}

export function collectVariables(nodes: ExprNode[]): Set<string> {
  const vars = new Set<string>();
  const valid = new Set(['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M']);
  const walk = (list: ExprNode[]) => {
    for (const n of list) {
      if (n.kind === 'const' && valid.has(n.name)) {
        vars.add(n.name);
      } else if (isTemplateNode(n)) {
        for (const s of n.slots as ExprNode[][]) walk(s);
      }
    }
  };
  walk(nodes);
  return vars;
}
