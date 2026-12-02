// Display names for lawful bases. Stored values (consent, s7(a) ...) stay the same; only the labels change.
export const BASIS_LABELS: Record<string, string> = {
  consent: "Consent (s. 6)",
  "s7(a)": "s. 7(a) Voluntarily provided for a specified purpose",
  "s7(b)": "s. 7(b) State subsidy, benefit, service, certificate, licence or permit",
  "s7(c)": "s. 7(c) State function under law, or sovereignty and security",
  "s7(d)": "s. 7(d) Legal obligation to disclose to the State",
  "s7(e)": "s. 7(e) Compliance with a judgment, decree or order",
  "s7(f)": "s. 7(f) Medical emergency",
  "s7(g)": "s. 7(g) Health services during an epidemic or threat to public health",
  "s7(h)": "s. 7(h) Safety and assistance during a disaster or breakdown of public order",
  "s7(i)": "s. 7(i) Employment purposes",
  unknown: "Not yet determined",
};

export const basisLabel = (b: string) => BASIS_LABELS[b] ?? b;
