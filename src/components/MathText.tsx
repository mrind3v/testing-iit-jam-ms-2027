import React, { useMemo } from 'react';
import katex from 'katex';

type Token =
  | { type: 'displayMath'; value: string }
  | { type: 'inlineMath'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'code'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'text'; value: string };

type Block =
  | { type: 'paragraph'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'table'; headers: string[]; rows: string[][] };

const TOKEN_RE =
  /(\$\$[\s\S]+?\$\$|(?<!\\)\$(?:\\.|[^$\\])+?(?<!\\)\$|\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  TOKEN_RE.lastIndex = 0;

  while ((match = TOKEN_RE.exec(input)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: input.slice(lastIndex, match.index) });
    }
    const raw = match[0];
    if (raw.startsWith('$$') && raw.endsWith('$$')) {
      tokens.push({ type: 'displayMath', value: raw.slice(2, -2).trim() });
    } else if (raw.startsWith('$') && raw.endsWith('$')) {
      tokens.push({ type: 'inlineMath', value: raw.slice(1, -1) });
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push({ type: 'bold', value: raw.slice(2, -2) });
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push({ type: 'code', value: raw.slice(1, -1) });
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push({ type: 'italic', value: raw.slice(1, -1) });
    } else {
      tokens.push({ type: 'text', value: raw });
    }
    lastIndex = match.index + raw.length;
  }

  if (lastIndex < input.length) {
    tokens.push({ type: 'text', value: input.slice(lastIndex) });
  }
  return tokens;
}

function splitTableRow(line: string): string[] {
  const cells: string[] = [];
  let buf = '';
  let inMath = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '\\' && i + 1 < line.length && (line[i + 1] === '|' || line[i + 1] === '$')) {
      buf += ch + line[i + 1];
      i += 1;
      continue;
    }
    if (ch === '$') {
      inMath = !inMath;
      buf += ch;
    } else if (ch === '|' && !inMath) {
      cells.push(buf.trim());
      buf = '';
    } else {
      buf += ch;
    }
  }
  cells.push(buf.trim());
  if (cells.length >= 2 && cells[0] === '' && cells[cells.length - 1] === '') {
    return cells.slice(1, -1);
  }
  return cells;
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  const rawParagraphs = text.split(/\n{2,}/);

  for (const para of rawParagraphs) {
    const trimmedPara = para.trim();
    if (!trimmedPara) continue;
    const lines = trimmedPara.split('\n');

    let i = 0;
    let paraBuf: string[] = [];

    const flushPara = () => {
      if (paraBuf.length > 0) {
        blocks.push({ type: 'paragraph', text: paraBuf.join('\n') });
        paraBuf = [];
      }
    };

    while (i < lines.length) {
      const line = lines[i];

      // Markdown pipe table detection
      if (
        line.trim().startsWith('|') &&
        i + 1 < lines.length &&
        isTableSeparatorLine(lines[i + 1])
      ) {
        flushPara();
        const headers = splitTableRow(line.trim());
        i += 2;
        const rows: string[][] = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) {
          rows.push(splitTableRow(lines[i].trim()));
          i += 1;
        }
        blocks.push({ type: 'table', headers, rows });
        continue;
      }

      // Markdown bullet list detection
      if (/^-\s+/.test(line.trim())) {
        flushPara();
        const items: string[] = [];
        while (i < lines.length && /^-\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^-\s+/, ''));
          i += 1;
        }
        blocks.push({ type: 'list', items });
        continue;
      }

      paraBuf.push(line);
      i += 1;
    }

    flushPara();
  }

  return blocks;
}

function renderKatex(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr, {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
    });
  } catch {
    return expr;
  }
}

function renderTokens(tokens: Token[]): React.ReactNode {
  return tokens.map((tok, tIdx) => {
    if (tok.type === 'displayMath') {
      return (
        <span
          key={tIdx}
          className="math-display"
          dangerouslySetInnerHTML={{ __html: renderKatex(tok.value, true) }}
        />
      );
    }
    if (tok.type === 'inlineMath') {
      return (
        <span
          key={tIdx}
          className="math-inline"
          dangerouslySetInnerHTML={{ __html: renderKatex(tok.value, false) }}
        />
      );
    }
    if (tok.type === 'bold') {
      return (
        <strong key={tIdx}>
          {renderTokens(tokenize(tok.value))}
        </strong>
      );
    }
    if (tok.type === 'code') {
      return (
        <code key={tIdx} className="inline-code">
          {tok.value}
        </code>
      );
    }
    if (tok.type === 'italic') {
      return (
        <em key={tIdx}>
          {renderTokens(tokenize(tok.value))}
        </em>
      );
    }
    const lines = tok.value.split('\n');
    return (
      <React.Fragment key={tIdx}>
        {lines.map((ln, lIdx) => (
          <React.Fragment key={lIdx}>
            {ln}
            {lIdx < lines.length - 1 ? <br /> : null}
          </React.Fragment>
        ))}
      </React.Fragment>
    );
  });
}

interface MathTextProps {
  text: string;
  className?: string;
}

/**
 * Renders prose mixed with KaTeX math (`$...$` and `$$...$$`), light inline markdown,
 * markdown pipe tables, and bullet lists. Only KaTeX-generated HTML is injected.
 */
export const MathText: React.FC<MathTextProps> = ({ text, className }) => {
  const blocks = useMemo(() => parseBlocks(text), [text]);
  const isSingleParagraph = blocks.length === 1 && blocks[0].type === 'paragraph';

  return (
    <span className={className ? `math-text ${className}` : 'math-text'}>
      {blocks.map((block, bIdx) => {
        if (block.type === 'table') {
          return (
            <span key={bIdx} className="math-table-wrap">
              <table className="math-table">
                <thead>
                  <tr>
                    {block.headers.map((h, hIdx) => (
                      <th key={hIdx}>{renderTokens(tokenize(h))}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx}>{renderTokens(tokenize(cell))}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </span>
          );
        }
        if (block.type === 'list') {
          return (
            <ul key={bIdx} className="math-list">
              {block.items.map((item, iIdx) => (
                <li key={iIdx}>{renderTokens(tokenize(item))}</li>
              ))}
            </ul>
          );
        }
        return (
          <span
            key={bIdx}
            className={isSingleParagraph ? 'math-inline-block' : 'math-paragraph'}
          >
            {renderTokens(tokenize(block.text))}
          </span>
        );
      })}
    </span>
  );
};
