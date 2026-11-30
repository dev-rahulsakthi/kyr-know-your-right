import React from "react";

/**
 * Formats text containing markdown bold (**text**) into JSX with <strong> tags.
 * Preserves unicode, Indic scripts, newlines, and punctuation.
 */
export function renderFormattedText(text: string): React.ReactNode {
  if (!text) return null;

  // Match and capture **bold text** tokens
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
