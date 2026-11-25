/**
 * Safe recursive-descent arithmetic parser & evaluator (zero eval/Function).
 * Supports +, -, *, ×, /, ÷, parentheses, decimals, commas, and unary signs.
 */

type Token =
  | { type: 'number'; value: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/' }
  | { type: 'lparen' }
  | { type: 'rparen' };

function normalizeExpression(raw: string): string {
  return raw
    .replace(/,/g, '')
    .replace(/[×xX]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/[−–—]/g, '-')
    .trim();
}

function tokenize(expr: string): Token[] | null {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let numStr = '';
      let dotCount = 0;
      while (i < expr.length && ((expr[i] >= '0' && expr[i] <= '9') || expr[i] === '.')) {
        if (expr[i] === '.') dotCount++;
        if (dotCount > 1) return null;
        numStr += expr[i];
        i++;
      }
      if (numStr === '.') return null;
      const num = parseFloat(numStr);
      if (!Number.isFinite(num)) return null;
      tokens.push({ type: 'number', value: num });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }

    return null;
  }

  return tokens;
}

function evaluateTokens(tokens: Token[]): number | null {
  if (tokens.length === 0) return null;
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseExpression = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;

    while (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value.match(/^[+-]$/)) {
      const op = (consume() as { type: 'op'; value: '+' | '-' }).value;
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }

    return left;
  };

  const parseTerm = (): number | null => {
    let left = parseFactor();
    if (left === null) return null;

    while (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value.match(/^[*/]$/)) {
      const op = (consume() as { type: 'op'; value: '*' | '/' }).value;
      const right = parseFactor();
      if (right === null) return null;
      if (op === '/') {
        if (right === 0) return null;
        left = left / right;
      } else {
        left = left * right;
      }
    }

    return left;
  };

  const parseFactor = (): number | null => {
    const tok = peek();
    if (!tok) return null;

    if (tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
      consume();
      const val = parseFactor();
      if (val === null) return null;
      return tok.value === '-' ? -val : val;
    }

    if (tok.type === 'number') {
      consume();
      return tok.value;
    }

    if (tok.type === 'lparen') {
      consume();
      const val = parseExpression();
      if (val === null) return null;
      if (peek()?.type !== 'rparen') return null;
      consume();
      return val;
    }

    return null;
  };

  const result = parseExpression();
  if (result === null || pos !== tokens.length || !Number.isFinite(result)) {
    return null;
  }
  return result;
}

/**
 * Evaluates a complete arithmetic expression strictly (returns null if invalid).
 */
export function evaluateMathExpression(raw: string): number | null {
  const normalized = normalizeExpression(raw);
  if (!normalized) return null;
  const tokens = tokenize(normalized);
  if (!tokens) return null;
  const val = evaluateTokens(tokens);
  if (val === null || !Number.isFinite(val)) return null;
  return Math.round(val * 100) / 100;
}

/**
 * Evaluates an expression gracefully while typing — trims trailing operators/open parens
 * so live subtotals stay visible as the user chains additions like "120 + 85 +".
 */
export function evaluateExpressionPreview(raw: string): number | null {
  const exact = evaluateMathExpression(raw);
  if (exact !== null) return exact;

  let trimmed = normalizeExpression(raw);
  if (!trimmed) return null;

  // Strip trailing operators or trailing decimal dots for live preview
  trimmed = trimmed.replace(/[+\-*/.(]+$/g, '').trim();
  if (!trimmed) return null;

  // Balance any unclosed left parentheses
  const openCount = (trimmed.match(/\(/g) || []).length;
  const closeCount = (trimmed.match(/\)/g) || []).length;
  if (openCount > closeCount) {
    trimmed += ')'.repeat(openCount - closeCount);
  }

  return evaluateMathExpression(trimmed);
}

/**
 * Checks whether the string contains an arithmetic operator (not just a single number).
 */
export function hasMathOperator(raw: string): boolean {
  const normalized = normalizeExpression(raw);
  if (!normalized) return false;
  // Look for +, *, /, parentheses, or a minus sign after the first character
  return /[+*/()]/.test(normalized) || normalized.slice(1).includes('-');
}

/**
 * Formats a computed number cleanly for an amount input field (max 2 decimals, no trailing zeros).
 */
export function formatCalcResult(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}
