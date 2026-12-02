// Plain-language labels. Words first, the playbook's code in brackets, so nothing loses precision.
import type { FlowType, ValidationStatus } from "./types.js";

export const FLOW_TYPE_LABEL: Record<FlowType, string> = {
  "1a": "In from the person",
  "1b": "In from a third party",
  "2": "In from another silo",
  "3a": "Out to a processor",
  "3b": "Out to another fiduciary",
  "3c": "To government or under a legal duty",
  "3d": "Sent outside India",
  "4": "Out to another silo",
  "5": "Kept and deleted (retired)",
  "6": "Where people send requests",
};
export const flowTypeLabel = (t: FlowType) => `${FLOW_TYPE_LABEL[t]} (${t})`;

export const VALIDATION_LABEL: Record<ValidationStatus, string> = {
  silo_reported: "Not yet checked",
  reconciled: "Checked",
  unmatched: "Didn't match (finding)",
};
