import { getCatalog, type UiLanguageCode } from "./i18n/index";
import { TopicId } from "./types";

export type ChecklistStageKey =
  | "appearance"
  | "evidence"
  | "arguments"
  | "generic_hearing";

export interface ChecklistData {
  title: string;
  items: string[];
  footer: string;
  printNote: string;
}

export function resolveChecklistStageKey(stageRaw: string): ChecklistStageKey {
  const s = (stageRaw || "").trim().toLowerCase();
  if (s.includes("appear")) return "appearance";
  if (s.includes("evid")) return "evidence";
  if (s.includes("argu")) return "arguments";
  return "generic_hearing";
}

export function getStageChecklist(
  stageRaw: string,
  lang: UiLanguageCode
): ChecklistData {
  const cat = getCatalog(lang);
  const key = resolveChecklistStageKey(stageRaw);
  const entry = cat.checklist.stages[key] ?? cat.checklist.stages.generic_hearing;
  return {
    title: entry.title,
    items: [...entry.items],
    footer: cat.checklist.footer,
    printNote: cat.checklist.printNote,
  };
}

export function getTopicChecklist(
  topic: TopicId,
  lang: UiLanguageCode
): ChecklistData {
  const cat = getCatalog(lang);
  const entry = cat.checklist.topics[topic] ?? cat.checklist.topics.general;
  return {
    title: entry.title,
    items: [...entry.items],
    footer: cat.checklist.footer,
    printNote: cat.checklist.printNote,
  };
}
