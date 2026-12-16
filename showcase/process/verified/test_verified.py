import json
import re
import unittest
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROCESS = HERE.parent
REVIEWS = PROCESS / 'reviews'
SCOPES = ('ada', 'java', 'rust', 'shared')
VERDICTS = ('supported', 'partly supported', 'contradicted', 'unverifiable')
OUTCOMES = ('published', 'narrowed', 'corrected', 'removed')
RECORDS = 'https://github.com/Alef-Keuffer/liftbridge-controller/blob/main/showcase/process/reviews/'
PAGE = (HERE / 'index.html').read_text(encoding='utf-8')
CLAIMS = {claim['id'] for path in ('claims.json', 'people/claims.json', 'corrections/claims.json')
          for claim in json.loads((PROCESS / path).read_text(encoding='utf-8'))}


def headings_verdicts_outcomes(scope):
    text = (REVIEWS / (scope + '.md')).read_text(encoding='utf-8')
    found = []
    for part in re.split(r'^#{2,3} ', text, flags=re.M)[1:]:
        verdict = re.search(r'^- \*\*Verdict:\*\* (.+)$', part, re.M)
        if verdict:
            outcome = re.search(r'^- \*\*Resolution:\*\* (\w+)', part, re.M)
            found.append((part.split('\n', 1)[0], verdict.group(1), outcome and outcome.group(1)))
    return found


def page_counts_by_scope_and(attribute):
    pattern = r'<[^>]*data-scope="(\w+)"[^>]*data-%s="([\w ]+)"[^>]*>(\d+)<' % attribute
    return {(scope, value): int(n) for scope, value, n in re.findall(pattern, PAGE)}


RECORDS_BY_SCOPE = {scope: headings_verdicts_outcomes(scope) for scope in SCOPES}
RESOLVED = {scope: {heading: outcome for heading, _, outcome in found} for scope, found in RECORDS_BY_SCOPE.items()}


class VerifiedPage(unittest.TestCase):
    def test_every_review_section_is_resolved(self):
        for scope in SCOPES:
            for heading, _, outcome in RECORDS_BY_SCOPE[scope]:
                self.assertIn(outcome, OUTCOMES, (scope, heading))

    def test_verdict_counts_match_the_review_records(self):
        expected = {}
        for scope in SCOPES:
            counts = Counter(verdict for _, verdict, _ in RECORDS_BY_SCOPE[scope])
            for verdict in VERDICTS:
                expected[(scope, verdict)] = counts[verdict]
            expected[(scope, 'all')] = sum(counts.values())
        self.assertEqual(page_counts_by_scope_and('verdict'), expected)

    def test_outcome_counts_match_the_resolutions(self):
        expected = {}
        for scope in SCOPES:
            counts = Counter(outcome for _, _, outcome in RECORDS_BY_SCOPE[scope])
            for outcome in OUTCOMES:
                expected[(scope, outcome)] = counts[outcome]
        self.assertEqual(page_counts_by_scope_and('outcome'), expected)

    def test_each_cited_claim_is_a_claim_resolved_as_the_page_says(self):
        cited = re.findall(r'data-claim="([^"]+)" data-scope="(\w+)" data-outcome="(\w+)"', PAGE)
        self.assertTrue(cited)
        for claim, scope, outcome in cited:
            self.assertIn(claim, CLAIMS)
            self.assertEqual(RESOLVED[scope].get(claim), outcome, claim)

    def test_every_changed_claim_is_cited(self):
        changed = {(heading, scope) for scope in SCOPES for heading, _, outcome in RECORDS_BY_SCOPE[scope]
                   if outcome != 'published' and heading in CLAIMS}
        cited = set(re.findall(r'data-claim="([^"]+)" data-scope="(\w+)"', PAGE))
        self.assertEqual(cited, changed)

    def test_links_to_review_records_resolve(self):
        links = re.findall(r'href="%s([^"#]+)"' % re.escape(RECORDS), PAGE)
        self.assertEqual(len(links), len(SCOPES))
        for link in links:
            self.assertTrue((REVIEWS / link).is_file(), link)


if __name__ == '__main__':
    unittest.main()
