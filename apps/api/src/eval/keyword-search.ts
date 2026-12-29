import { sql, type SQL } from 'drizzle-orm';
import { offers } from '../db/schema.js';
import { extractSkills } from '../ingest/skills.js';

/** Skills count as phrases and job titles word by word, because few offers repeat a whole title. */
export function keywordTerms(cvText: string, titles: string[]): string[] {
  const titleWords = titles.flatMap((title) => title.toLowerCase().split(/\s+/));
  const skills = extractSkills(cvText).map((skill) => skill.toLowerCase());
  return [...new Set([...skills, ...titleWords.filter((word) => word !== 'and')])];
}

/** Makes "front-end", "Front End" and "Node.js/React" match "frontend", "node" and "react". */
function normalize(text: SQL): SQL {
  const joined = sql`regexp_replace(lower(${text}), '\\m(front|back|full)[ -]?(end|stack)\\M', '\\1\\2', 'g')`;
  return sql`regexp_replace(replace(${joined}, '/', ' '), '\\.js\\M', '', 'g')`;
}

const weighted = (text: SQL, weight: string) =>
  sql`setweight(to_tsvector('simple', ${normalize(text)}), ${weight}::"char")`;

/** No stemming, because offers are in several languages. */
const offerDocument = sql`(${weighted(sql`${offers.title}`, 'A')}
  || ${weighted(sql`array_to_string(${offers.skills}, ', ')`, 'B')}
  || ${weighted(sql`${offers.description}`, 'D')})`;

/** The words of an offer that the terms mention, and no others: its text can't be published. */
export function offerKeywords(terms: string[]): SQL<string> {
  const wanted = sql`tsvector_to_array(to_tsvector('simple', ${normalize(sql`${terms.join(' , ')}::text`)}))`;
  return sql<string>`(select ts_delete(document, array(
      select lexeme from unnest(document) where lexeme <> all (${wanted})))::text
    from (select ${offerDocument} as document) as offer)`;
}

/** Scores the output of `offerKeywords`: the sum of Postgres's rank for each term found. */
export function keywordScore(keywords: SQL, terms: string[]): SQL<number> {
  return sql<number>`(select coalesce(sum(ts_rank(${keywords}::tsvector, query)), 0)::float8
    from (select distinct phraseto_tsquery('simple', ${normalize(sql`term`)}) as query
      from unnest(${sql.param(terms)}::text[]) as term) as queries
    where ${keywords}::tsvector @@ query)`;
}
