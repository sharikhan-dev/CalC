import type { ExprNode } from '../core/types';
import { exprToPlainString, collectVariables, isTemplateNode } from '../core/tokens';

/**
 * Shared Expression Parser Layer
 * Validates structural token syntax (balanced brackets, non-empty template slots)
 * before handing off to the Pratt evaluator.
 */
export interface ValidationResult {
  valid: boolean;
  errorType?: 'Syntax ERROR' | 'Argument ERROR';
  message?: string;
}

export function validateExpressionTree(nodes: ExprNode[]): ValidationResult {
  if (nodes.length === 0) return { valid: true };
  let parenDepth = 0;

  const walk = (list: ExprNode[]): ValidationResult => {
    for (const node of list) {
      if (node.kind === 'char') {
        if (node.value === '(') parenDepth++;
        else if (node.value === ')') {
          parenDepth--;
          if (parenDepth < 0) {
            return { valid: false, errorType: 'Syntax ERROR', message: 'Unmatched closing parenthesis' };
          }
        }
      } else if (node.kind === 'func') {
        parenDepth++;
      } else if (isTemplateNode(node)) {
        for (const slot of node.slots as ExprNode[][]) {
          if (slot.length === 0) {
            return { valid: false, errorType: 'Syntax ERROR', message: 'Empty template slot' };
          }
          const sub = walk(slot);
          if (!sub.valid) return sub;
        }
      }
    }
    return { valid: true };
  };

  return walk(nodes);
}

export { exprToPlainString, collectVariables, isTemplateNode };
