import { roleOf } from './role-filter.js';

const js = ['TypeScript'];

describe('roleOf', () => {
  it.each([
    ['AI Engineer', [], 'ai'],
    ['Senior Machine Learning Engineer', ['Python'], 'ai'],
    ['Desarrollador de IA', [], 'ai'],
    ['Full-Stack Developer (Java + React)', ['Java', 'React'], 'full-stack'],
    ['Programador/a Full Stack', js, 'full-stack'],
    ['Front End Engineer', js, 'frontend'],
    ['Desenvolvedor(a) Front-End Sênior', js, 'frontend'],
    ['Backend Developer (NestJS)', ['NestJS'], 'backend'],
    ['Senior Software Engineer', js, 'software'],
    ['Java Angular Developer', ['Java', 'Angular'], 'software'],
  ])('keeps %s', (title, skills, role) => {
    expect(roleOf({ title, skills })).toBe(role);
  });

  it.each([
    ['Salesforce Consultant', js],
    ['Salesforce Developer', js],
    ['SAP Developer', js],
    ['SAP UI5/CAP Developer', js],
    ['Lead ServiceNow Developer', js],
    ['Drupal Front-End Developer', js],
    ['WordPress Developer', js],
    ['QA Automation Engineer', js],
    ['Technical Support Engineer', js],
    ['Sales Engineer', js],
    ['Engineering Manager, AI Platforms', js],
    ['AI Trainer', js],
    ['Accountant', js],
    ['DevOps Engineer', js],
    ['Java Backend Developer', ['Java', 'Spring']],
    ['Software Engineer (Rust)', ['Rust']],
  ])('rejects %s', (title, skills) => {
    expect(roleOf({ title, skills })).toBeNull();
  });
});
