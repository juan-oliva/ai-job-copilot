export const ROLES = ['ai', 'full-stack', 'frontend', 'backend', 'software'] as const;
export type Role = (typeof ROLES)[number];

const REJECTED = [
  /salesforce|\bsap\b|servicenow|sharepoint|power platform|dynamics 365/i,
  /drupal|word ?press/i,
  /\b(qa|sdet|testers?|test automation|quality)\b/i,
  /\bsupport\b|\bsales\b|\bmarket(er|ing)\b/i,
  /\b(manager|director|head of|vp|chief|cto)\b/i,
  /\b(professor|teacher|instructor|trainer|tutor)\b|task creation|annotat/i,
  /\bsecurity\b|cyber/i,
];

// English, Spanish, Portuguese, German and French job titles.
const BUILDER =
  /engineer|developer|\bdev\b|architect|tech(nical)? lead|ingenier|desarroll|programador|desenvolv|engenheir|entwickl|d[ée]velopp/i;
const AI = /\b(ai|ia|gen ?ai|llms?|ml|machine learning|agentic|agents?)\b/i;
const FULL_STACK = /full.{0,2}stack/i;
const FRONTEND = /front.?end/i;
const BACKEND = /back.?end/i;
const SOFTWARE =
  /\b(software|web|product|application) (engineer|developer|architect)|(desarroll|desenvolv|engenheir|ingenier)\S* de software|software.?entwickl/i;
const JAVASCRIPT_TITLE =
  /typescript|javascript|\breact|\bnode\b|node\.?js|next\.?js|angular|\bvue|svelte|nest\.?js/i;
const JAVASCRIPT_SKILLS = [
  ...['TypeScript', 'JavaScript', 'React', 'React Native', 'Next.js', 'Node.js', 'NestJS'],
  ...['Angular', 'Vue', 'Nuxt', 'Svelte', 'Express'],
];

/** The target role an offer fits, or null if it should be left out. */
export function roleOf({ title, skills }: { title: string; skills: string[] }): Role | null {
  if (!BUILDER.test(title) || REJECTED.some((pattern) => pattern.test(title))) return null;
  if (AI.test(title)) return 'ai';
  if (!skills.some((skill) => JAVASCRIPT_SKILLS.includes(skill))) return null;
  if (FULL_STACK.test(title)) return 'full-stack';
  if (FRONTEND.test(title)) return 'frontend';
  if (BACKEND.test(title)) return 'backend';
  return SOFTWARE.test(title) || JAVASCRIPT_TITLE.test(title) ? 'software' : null;
}
