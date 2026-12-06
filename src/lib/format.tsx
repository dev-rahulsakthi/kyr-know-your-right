import React from "react";

function renderInlineBold(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+?\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
      const boldText = part.slice(2, -2);
      return (
        <strong key={index} className="font-semibold text-[#0F172A]">
          {boldText}
        </strong>
      );
    }
    return part;
  });
}

/**
 * Formats text containing markdown bold (**text**) and bullet lists (* or -).
 * Preserves unicode, Indic scripts, newlines, and punctuation.
 */
export function renderFormattedText(text: string): React.ReactNode {
  if (!text) return null;

  const lines = text.split(/\r?\n/);
  const nodes: React.ReactNode[] = [];
  let listItems: string[] = [];
  let textBuffer: string[] = [];

  const flushText = (keyPrefix: string) => {
    if (textBuffer.length === 0) return;
    const joined = textBuffer.join("\n").trim();
    if (joined) {
      nodes.push(
        <span key={keyPrefix} className="block whitespace-pre-line">
          {renderInlineBold(joined)}
        </span>
      );
    }
    textBuffer = [];
  };

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    nodes.push(
      <ul key={keyPrefix} className="my-1.5 list-disc space-y-1 pl-5">
        {listItems.map((item, idx) => (
          <li key={`${keyPrefix}-li-${idx}`}>{renderInlineBold(item)}</li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((line, idx) => {
    const bulletMatch = line.match(/^\s*[-*]\s+(.+)$/);
    if (bulletMatch) {
      flushText(`t-${idx}`);
      listItems.push(bulletMatch[1].trim());
    } else {
      flushList(`l-${idx}`);
      textBuffer.push(line);
    }
  });

  flushList("l-end");
  flushText("t-end");

  if (nodes.length === 0) {
    return renderInlineBold(text);
  }
  return <>{nodes}</>;
}
