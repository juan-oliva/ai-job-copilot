import { extractSkills } from './skills.js';

describe('extractSkills', () => {
  it.each([
    ['React.js, Node.js and Next.js', ['React', 'Next.js', 'Node.js']],
    ['typescript/react', ['TypeScript', 'React']],
    ['React Native', ['React', 'React Native']],
    ['Java', ['Java']],
    ['JavaScript', ['JavaScript']],
    ['C#, C++ and .NET', ['C#', 'C++', '.NET']],
    ['Python, Go, Rust', ['Python', 'Go', 'Rust']],
    ['Experience with Go.', ['Go']],
    ['Postgres on AWS with CI/CD', ['PostgreSQL', 'AWS', 'CI/CD']],
    ['LLM apps with RAG', ['LLMs', 'RAG']],
  ])('finds the skills in "%s"', (text, skills) => {
    expect(extractSkills(text)).toEqual(skills);
  });

  it.each([
    'React quickly to incidents, and react to change',
    'Go to market and go live. Go above and beyond',
    'We express trust, rest well and swift decisions spring from it',
    'Visit example.net',
  ])('finds none in "%s"', (text) => {
    expect(extractSkills(text)).toEqual([]);
  });
});
