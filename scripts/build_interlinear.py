"""
Builds public/interlinear: each verse of the Reina-Valera 1909 with its Hebrew or Greek words
and the part of the verse that translates each one. The files are in the repository:
run it only to update them.

    python scripts/build_interlinear.py FOLDER

FOLDER holds these files of https://github.com/Clear-Bible/Alignments (data/, CC BY 4.0):
WLCM.tsv, SBLGNT.tsv, ot_RV09.tsv, nt_RV09.tsv, WLCM-RV09-manual.json and SBLGNT-RV09-manual.json

PSA/37.json is {"7": ["Calla á Jehová, …", [["דּוֹם", "H1826", [0, 5]], …]]}: the verse, and for each word
its Strong's number (or "") and where its translation starts and ends, once for each separate piece.
"""
import csv
import json
import re
import shutil
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

BOOKS = (
    'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN '
    'HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH '
    '1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'
).split()
OUTPUT = Path(__file__).resolve().parent.parent / 'public' / 'interlinear'
# Hebrew prefixes and endings (and, the, in, to, his…). Their numbers are not in Strong's dictionary
AFFIX = re.compile(r'^\d+[a-z]$')
# How often a Spanish word and an original one go together, from 0 to 1, to link them where nobody did
MIN_SCORE = 0.05
STEM_LETTERS = 5
# Hebrew's mark before an object, which is not translated
OBJECT_MARK = 'H853'
# In Hebrew they are endings, never the word itself
POSSESSIVES = set('mi mis tu tus su sus nuestro nuestra nuestros nuestras vuestro vuestra vuestros vuestras'.split())
AFFIX_KINDS = {'preposition', 'conjunction', 'particle', 'suffix', 'pronoun', 'article'}


def read_rows(path):
    with open(path, encoding='utf-8-sig', newline='') as file:
        yield from csv.DictReader(file, delimiter='\t', quoting=csv.QUOTE_NONE)


def read_verses(path):
    """The text of each verse, and where each of its tokens is"""
    texts, spans, original_verses = defaultdict(str), {}, defaultdict(list)
    glued = set()
    for row in read_rows(path):
        verse, text = row['id'][:8], row['text']
        if texts[verse] and verse not in glued:
            texts[verse] += ' '
        glued.discard(verse)
        start = len(texts[verse])
        texts[verse] += text
        if row['exclude'] != 'y':
            spans[row['id']] = (start, start + len(text))
        if row['skip_space_after'] == 'y':
            glued.add(verse)
        if verse not in original_verses[row['source_verse']]:
            original_verses[row['source_verse']].append(verse)
    return texts, spans, original_verses


def read_words(path, is_hebrew):
    """The original words in order: (id, verse, text, Strong's number, ids of its parts)"""
    words = {}
    for row in read_rows(path):
        part = row['id']
        word = words.setdefault(part[:12], {'verse': part[1:9], 'text': '', 'strongs': '', 'main': '', 'parts': []})
        word['text'] += row['text']
        word['parts'].append(part)
        number = row['strongs'].lstrip('GH')
        # The Greek article has no word of its own in Spanish that can be told apart
        word['is_article'] = row['pos'] == 'det' and number == '3588'
        is_affix = is_hebrew and AFFIX.match(number) and row['pos'] in AFFIX_KINDS
        if re.match(r'\d', number) and not is_affix and not word['strongs']:
            word['main'] = part
            word['strongs'] = ('H' if is_hebrew else 'G') + str(int(re.match(r'\d+', number)[0]))
    return words


def merge(spans, text):
    """Neighbouring tokens become one piece"""
    pieces = []
    for start, end in sorted(set(spans)):
        if pieces and not text[pieces[-1]:start].strip():
            pieces[-1] = end
        else:
            pieces += [start, end]
    return pieces


def build(folder, source, target, is_hebrew, chapters):
    texts, spans, original_verses = read_verses(folder / f'{target}_RV09.tsv')
    words = read_words(folder / f'{source}.tsv', is_hebrew)
    translated = defaultdict(list)
    with open(folder / f'{source}-RV09-manual.json', encoding='utf-8') as file:
        for record in json.load(file)['records']:
            for part in record['source']:
                translated[part].extend(token for token in record['target'] if token in spans)

    # The numbers of the verses are those of the Spanish text: the Hebrew ones differ here and there.
    # A few links go to the wrong verse
    by_original = defaultdict(list)
    for word in words.values():
        known = original_verses.get(word['verse'])
        tokens = [] if word['is_article'] else [token for part in word['parts'] for token in translated.get(part, [])]
        word['tokens'] = [token for token in tokens if not known or token[:8] in known]
        # Of "vuestros viejos", only "vuestros" may be linked
        get_text = lambda token: texts[token[:8]][slice(*spans[token])].lower()
        word['is_linked'] = any(
            token in word['tokens'] and not (is_hebrew and get_text(token) in POSSESSIVES) for token in translated.get(word['main'], [])
        )
        word['at'] = Counter(token[:8] for token in word['tokens']).most_common(1)[0][0] if word['tokens'] else None
        by_original[word['verse']].append(word)
    by_verse = defaultdict(list)
    for original, group in by_original.items():
        # A word without translation goes with the one before it
        at = next((word['at'] for word in group if word['at']), original_verses.get(original, [None])[0])
        for word in group:
            at = word['at'] = word['at'] or at
            if at:
                word['tokens'] = [token for token in word['tokens'] if token[:8] == at]
                by_verse[at].append(word)

    find_missing(by_verse, spans, lambda token: get_stem(texts[token[:8]][slice(*spans[token])]))
    for verse, group in by_verse.items():
        chapters[verse[:5]][int(verse[5:])] = [texts[verse], [
            [word['text'], word['strongs'], merge([spans[token] for token in word['tokens']], texts[verse])] for word in group
        ]]


def get_stem(word):
    """The same for "calla", "callad" and "callaron" """
    plain = ''.join(letter for letter in unicodedata.normalize('NFD', word.lower()) if not unicodedata.combining(letter))
    return plain[:STEM_LETTERS]


def find_missing(by_verse, spans, get_form):
    """
    Some words were left without a link. If the verse has a free Spanish word that translates
    the same Strong's number in other verses, that's the one
    """
    pairs, forms, numbers, verse_tokens = Counter(), Counter(), Counter(), defaultdict(list)
    for token in spans:
        forms[get_form(token)] += 1
        verse_tokens[token[:8]].append(token)
    for group in by_verse.values():
        for word in group:
            if word['is_linked']:
                numbers[word['strongs']] += 1
                pairs.update({(word['strongs'], get_form(token)) for token in word['tokens']})
    for verse, group in by_verse.items():
        tokens = verse_tokens[verse]
        used = {token for word in group for token in word['tokens']}
        options = []
        for position, word in enumerate(group):
            if word['is_linked'] or not word['strongs'] or word['is_article'] or word['strongs'] == OBJECT_MARK:
                continue
            for index, token in enumerate(tokens):
                form = get_form(token)
                seen = pairs[word['strongs'], form]
                if token in used or not seen:
                    continue
                # Both ways: "de" is common everywhere, and a rare word may come from this one just once
                score = 2 * seen / (forms[form] + numbers[word['strongs']])
                if score >= MIN_SCORE:
                    distance = abs(position / len(group) - index / len(tokens))
                    options.append((distance - score, position, token))
        for _, position, token in sorted(options):
            if token not in used and not group[position]['is_linked']:
                group[position]['tokens'].append(token)
                group[position]['is_linked'] = True
                used.add(token)


def main():
    folder = Path(sys.argv[1])
    chapters = defaultdict(dict)
    build(folder, 'WLCM', 'ot', True, chapters)
    build(folder, 'SBLGNT', 'nt', False, chapters)
    shutil.rmtree(OUTPUT, ignore_errors=True)
    for key, verses in chapters.items():
        path = OUTPUT / BOOKS[int(key[:2]) - 1] / f'{int(key[2:])}.json'
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(dict(sorted(verses.items())), ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'{len(chapters)} chapters')


if __name__ == '__main__':
    main()
