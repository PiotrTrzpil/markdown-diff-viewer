import { Lexer, type Token, type Tokens } from "marked";

export interface BlockPosition {
  start: { line: number };
}

export type MarkdownBlockType =
  | "heading"
  | "paragraph"
  | "code"
  | "list"
  | "blockquote"
  | "thematicBreak"
  | "html"
  | "table"
  | "other";

export interface MarkdownBlock {
  type: MarkdownBlockType;
  /** Inner content of the block (no heading `#` prefix, no code fences) */
  value: string;
  /** Heading depth (1–6) when type === "heading" */
  depth?: 1 | 2 | 3 | 4 | 5 | 6;
  /** Fenced code language when type === "code" */
  lang?: string | null;
  /** 1-based starting line in source markdown */
  position?: BlockPosition;
}

export type ParagraphBlock = MarkdownBlock & { type: "paragraph" };

export interface MarkdownRoot {
  type: "root";
  children: MarkdownBlock[];
}

function countNewlines(s: string): number {
  let count = 0;
  for (let i = 0; i < s.length; i++) {
    if (s.charCodeAt(i) === 10) count++;
  }
  return count;
}

function serializeList(token: Tokens.List): string {
  return token.items
    .map((item, i) => {
      const marker = token.ordered ? `${i + 1}. ` : "- ";
      return marker + item.text.trimEnd();
    })
    .join("\n");
}

function tokenToBlock(token: Token, line: number): MarkdownBlock | null {
  const position: BlockPosition = { start: { line } };

  switch (token.type) {
    case "space":
      return null;
    case "heading": {
      const h = token as Tokens.Heading;
      const depth = Math.min(6, Math.max(1, h.depth)) as 1 | 2 | 3 | 4 | 5 | 6;
      return { type: "heading", value: h.text, depth, position };
    }
    case "paragraph":
    case "text": {
      const p = token as Tokens.Paragraph;
      return { type: "paragraph", value: p.text, position };
    }
    case "code": {
      const c = token as Tokens.Code;
      return { type: "code", value: c.text, lang: c.lang || null, position };
    }
    case "list":
      return { type: "list", value: serializeList(token as Tokens.List), position };
    case "blockquote": {
      const bq = token as Tokens.Blockquote;
      return { type: "blockquote", value: bq.text.trimEnd(), position };
    }
    case "hr":
      return { type: "thematicBreak", value: "---", position };
    case "html": {
      const h = token as Tokens.HTML;
      return { type: "html", value: h.raw.trimEnd(), position };
    }
    case "table": {
      const t = token as Tokens.Table;
      return { type: "table", value: t.raw.trimEnd(), position };
    }
    default: {
      const raw = "raw" in token && typeof token.raw === "string" ? token.raw.trimEnd() : "";
      if (!raw) return null;
      return { type: "other", value: raw, position };
    }
  }
}

export function parseMarkdown(source: string): MarkdownRoot {
  const tokens = Lexer.lex(source, { gfm: true });
  const children: MarkdownBlock[] = [];
  let line = 1;

  for (const token of tokens) {
    const startLine = line;
    if ("raw" in token && typeof token.raw === "string") {
      line += countNewlines(token.raw);
    }
    const block = tokenToBlock(token, startLine);
    if (block) children.push(block);
  }

  return { type: "root", children };
}

/** Extract top-level blocks from a markdown AST */
export function extractBlocks(tree: MarkdownRoot): MarkdownBlock[] {
  return tree.children;
}

/** Returns inner content of a block node (no heading prefix, no code fences) */
export function blockInnerText(node: MarkdownBlock): string {
  return node.value;
}

/** Serialize a block node back to a stable string for comparison */
export function blockToText(node: MarkdownBlock): string {
  if (node.type === "heading") {
    return "#".repeat(node.depth ?? 1) + " " + node.value;
  }
  if (node.type === "code") {
    return "```" + (node.lang || "") + "\n" + node.value + "\n```";
  }
  return node.value;
}

/** Join adjacent paragraphs into one, with a space between their text. */
export function concatParagraphs(nodes: MarkdownBlock[]): ParagraphBlock {
  if (nodes.length === 0) {
    throw new Error("concatParagraphs: no nodes");
  }
  for (const node of nodes) {
    if (node.type !== "paragraph") {
      throw new Error(`concatParagraphs: expected paragraph, got ${node.type}`);
    }
  }
  return {
    type: "paragraph",
    value: nodes.map((n) => n.value).join(" "),
    position: nodes[0].position,
  };
}

/** Get the HTML wrapper tag string for a block node */
export function getWrapTag(node: MarkdownBlock): string {
  switch (node.type) {
    case "heading":
      return `h${node.depth ?? 1}`;
    case "paragraph":
      return "p";
    case "blockquote":
      return "blockquote";
    case "code":
      return "pre";
    case "list":
      return "ul";
    default:
      return "div";
  }
}
