"""Validate the browser evidence against the same locale catalog as the APK."""
from collections import Counter
from pathlib import Path
import json
import sys

root = Path(sys.argv[1])
def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))

locales = {lang: read(Path(f'src/curriculum/locales/{lang}/locale.json')) for lang in ('fr', 'en')}
fr = locales['fr']
def caption(locale, key):
    return (locale['messages'].get('audio.' + key) or locale['messages'].get(key)
            or locale['heritage'].get(key) or locale.get('audioCaptions', {}).get(key))

def check_media(events, label):
    paths = {'/' + path for key, path in fr['audio'].items() if caption(fr, key) == label}
    assert paths and [event for event, _ in events].count('ended') == 1, (label, events)
    assert events[0][0] == 'playing' and events[-1][0] == 'ended'
    assert all(e in ('playing','ended') and path in paths for e, path in events), (label, events)

out = {}
for target in ('Redmi','FireOS5'):
    result = out[target] = {}
    for mode in ('local','live'):
        rows = [json.loads(line) for line in (root/f'{target}-{mode}.jsonl').read_text(encoding='utf8').splitlines()]
        assert rows[0]['target'] == target and rows[0]['mode'] == mode
        keys = [(row['lang'], row['key']) for row in rows if 'key' in row]
        assert sorted(keys) == sorted((lang, key) for lang, loc in locales.items() for key in loc['audio'])
        for row in rows[1:]:
            events = row['trace']
            if 'key' in row:
                loc = locales[row['lang']]
                assert row['caption'] == caption(loc, row['key']) == next(e[2] for e in events if e[0]=='show')
                assert [e[3] for e in events if e[0]=='ended'] == ['/' + loc['audio'][row['key']]]
            else:
                key = {'3P-tanwin-false':'annual.review.fr','3P-tanwin-true':'annual.correct.fr',
                       'deferred':'enc_bravo_1','control':'enc_bravo_1',
                       '1P-compter-false':'feedback.numberCountWrong','1P-compter-true':'feedback.numberCountCorrect'}[row['id']]
                assert next(e[3] for e in events if e[0]=='ended') == '/' + fr['audio'][key]
                assert next(e[2] for e in events if e[0]=='show') == caption(fr,key)
        result[mode] = dict(Counter(lang for lang, _ in keys))

    panels = read(root/f'panels-{target}.json')
    assert not panels['errors'] and len(panels['activities']) == 60
    for activity in panels['activities']:
        assert len(activity['media']) == 2, activity
        for i, events in enumerate(activity['media']):
            check_media(events, activity['captions'][i])
    result['panels'] = dict(Counter(a['n'] for a in panels['activities']))

    annual = read(root/f'tasks-{target}.json')
    assert not annual['errors'] and [r['n'] for r in annual['rows']] == [f'{i}P' for i in range(2,9)]
    levels = result['annual'] = {}
    total = Counter()
    hints = []
    for level in annual['rows']:
        assert not level['issues']
        stats = Counter()
        previous_skip = None
        for task in level['tasks']:
            for event in task['events']:
                text = event['shown']
                if event['action'] == 'hint':
                    check_media(event['media'], text)
                    hints.append(text)
                    stats['hint'] += 1
                    continue
                category = {caption(fr,'annual.'+k+'.fr'):k for k in ('correct','review','skipped')}[text]
                stats[category] += 1
                now = task['answerAt']
                if not event['media']:
                    assert category == 'skipped' and previous_skip is not None and now - previous_skip < 5010, task
                    stats['silentSkip'] += 1
                else:
                    check_media(event['media'], text)
                previous_skip = now if category == 'skipped' else None
        levels[level['n']] = dict(stats)
        total.update(stats)
    assert sorted(hints) == sorted(caption(fr, k) for k in fr['audio'] if k.startswith('fennec.') and k.endswith('.hintFr'))
    assert [total[k] for k in ('correct','review','skipped','hint')] == [150,61,176,8]
    result['totals'] = dict(total)
print(json.dumps(out,indent=2,ensure_ascii=False))
