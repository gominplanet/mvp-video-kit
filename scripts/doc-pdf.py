#!/usr/bin/env python3
"""Print HTML or simple Markdown documents to PDF (documents for people are PDFs, not Markdown files to open).

    python3 scripts/doc-pdf.py docs/quick-start.md      -> quick-start.pdf next to it
    python3 scripts/doc-pdf.py some.html                                      -> some.pdf

Uses Google Chrome headless with a throwaway profile, so nothing extra is installed and the user's
Chrome profile is never touched. The Markdown subset: # headings, - and 1. lists,
- [ ] checkboxes, **bold**, *italic*, `code`, [links](url), ``` code blocks ```, > notes, | tables |, paragraphs,
and a line <!-- pagebreak --> to start a new page.
Lists don't nest. An indented line right under a list item continues it; a blank line or a table ends the list.
"""
import sys as _sy; [_x.reconfigure(encoding='utf-8', errors='replace') for _x in (_sy.stdout, _sy.stderr) if hasattr(_x, 'reconfigure')]  # Windows consoles default to cp1252
import html, os, re, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Google Chrome in headless mode with a throwaway profile (the user's own profile is never opened).
# Remotion's chrome-headless-shell hangs on --print-to-pdf, so Google Chrome itself is used.
_pf = [os.environ.get(k, '') for k in ('PROGRAMFILES', 'PROGRAMFILES(X86)', 'LOCALAPPDATA')]
CHROME = next((p for p in ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', os.path.expanduser('~/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')]
               + [os.path.join(d, 'Google', 'Chrome', 'Application', 'chrome.exe') for d in _pf if d]
               # Windows: Microsoft Edge prints PDFs the same way and is always there.
               + [os.path.join(d, 'Microsoft', 'Edge', 'Application', 'msedge.exe') for d in _pf if d]
               if os.path.exists(p)), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')

CSS = """
@page { size: Letter; margin: 15mm 15mm 16mm; }
* { box-sizing: border-box; }
body { font-family: -apple-system, 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 10.5pt; line-height: 1.45; color: #1d1d1f; margin: 0; }
h1 { font-size: 22pt; margin: 0 0 6pt; letter-spacing: -0.3pt; }
h2 { font-size: 14pt; margin: 16pt 0 5pt; padding-bottom: 3pt; border-bottom: 1.5pt solid #1d1d1f; }
h3 { font-size: 11.5pt; margin: 12pt 0 4pt; }
p { margin: 4pt 0 6pt; }
ul, ol { margin: 3pt 0 8pt; padding-left: 16pt; }
li { margin: 2.5pt 0; }
li.box { list-style: none; margin-left: -14pt; }
li.box::before { content: '\\2610'; display: inline-block; width: 14pt; font-size: 12pt; }
code { font-family: Menlo, monospace; font-size: 9pt; background: #f1f1f3; padding: 0.5pt 3pt; border-radius: 3pt; }
table { width: 100%; border-collapse: collapse; margin: 6pt 0 10pt; }
th, td { text-align: left; vertical-align: top; padding: 4pt 6pt; border-bottom: 0.6pt solid #d8d8dc; }
th { font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.4pt; color: #6e6e73; }
tr { break-inside: avoid; }
h1, h2, h3 { break-after: avoid; }
.pagebreak { break-before: page; }
.muted { color: #6e6e73; }
pre { font-family: Menlo, monospace; font-size: 8.8pt; background: #f1f1f3; padding: 6pt 8pt; border-radius: 4pt; white-space: pre-wrap; margin: 4pt 0 8pt; break-inside: avoid; }
blockquote { margin: 6pt 0; padding: 4pt 10pt; border-left: 3pt solid #22c55e; background: #f3fbf5; }
a { color: #0b63ce; text-decoration: none; }
hr { border: none; border-top: 0.6pt solid #d8d8dc; margin: 10pt 0; }
"""

def inline(s):
    s = html.escape(s)
    s = re.sub(r'`([^`]+)`', r'<code>\1</code>', s)
    s = re.sub(r'\*\*([^*]+)\*\*', r'<b>\1</b>', s)
    s = re.sub(r'(?<![\w*])\*([^*\n]+)\*(?![\w*])', r'<i>\1</i>', s)
    s = re.sub(r'\[([^\]]+)\]\(([^)\s]+)\)', r'<a href="\2">\1</a>', s)
    return s

def md_to_html(md, title):
    out, lines, i = [], md.split('\n'), 0
    while i < len(lines):
        ln = lines[i]
        if not ln.strip():
            i += 1; continue
        if ln.strip().startswith('```'):
            i += 1; code = []
            while i < len(lines) and not lines[i].strip().startswith('```'):
                code.append(lines[i]); i += 1
            out.append('<pre>' + html.escape('\n'.join(code)) + '</pre>'); i += 1; continue
        if ln.startswith('>'):
            q = []
            while i < len(lines) and lines[i].startswith('>'):
                q.append(lines[i].lstrip('> ').strip()); i += 1
            out.append('<blockquote>' + inline(' '.join(q)) + '</blockquote>'); continue
        if re.fullmatch(r'\s*(-{3,}|\*{3,})\s*', ln):
            out.append('<hr>'); i += 1; continue
        if ln.strip() == '<!-- pagebreak -->':
            out.append('<div class="pagebreak"></div>'); i += 1; continue
        m = re.match(r'^(#{1,3})\s+(.*)', ln)
        if m:
            n = len(m.group(1)); out.append(f'<h{n}>{inline(m.group(2))}</h{n}>'); i += 1; continue
        if ln.lstrip().startswith('|'):
            rows = []
            while i < len(lines) and lines[i].lstrip().startswith('|'):
                cells = [c.strip() for c in lines[i].strip().strip('|').split('|')]
                if not all(re.fullmatch(r':?-{2,}:?', c) for c in cells): rows.append(cells)
                i += 1
            out.append('<table><tr>' + ''.join(f'<th>{inline(c)}</th>' for c in rows[0]) + '</tr>' +
                       ''.join('<tr>' + ''.join(f'<td>{inline(c)}</td>' for c in r) + '</tr>' for r in rows[1:]) + '</table>')
            continue
        if re.match(r'^\s*([-*]|\d+\.)\s+', ln):
            ordered = bool(re.match(r'^\s*\d+\.', ln))
            items = []
            while i < len(lines) and re.match(r'^\s*([-*]|\d+\.)\s+', lines[i]):
                body = re.sub(r'^\s*([-*]|\d+\.)\s+', '', lines[i])
                # an indented line right under an item is the rest of its text
                while i + 1 < len(lines) and re.match(r'^\s+\S', lines[i + 1]) and not re.match(r'^\s*([-*]\s|\d+\.\s|\||```|>)', lines[i + 1]):
                    i += 1; body += ' ' + lines[i].strip()
                box = body.startswith('[ ] ')
                items.append(f'<li class="box">{inline(body[4:])}</li>' if box else f'<li>{inline(body)}</li>')
                i += 1
            tag = 'ol' if ordered else 'ul'
            start = ' start="%s"' % re.match(r'^\s*(\d+)', ln).group(1) if ordered else ''
            out.append(f'<{tag}{start}>' + ''.join(items) + f'</{tag}>')
            continue
        para = []
        while i < len(lines) and lines[i].strip() and not re.match(r'^(#{1,3}\s|\s*([-*]|\d+\.)\s|\s*\||```|>)', lines[i]):
            para.append(lines[i].strip()); i += 1
        out.append(f'<p>{inline(" ".join(para))}</p>')
    return f'<!doctype html><html><head><meta charset="utf-8"><title>{html.escape(title)}</title><style>{CSS}</style></head><body>{"".join(out)}</body></html>'

def print_pdf(html_text, pdf_path):
    import shutil
    pdf_path = os.path.abspath(pdf_path)
    with tempfile.NamedTemporaryFile('w', suffix='.html', delete=False, encoding='utf-8') as f:
        f.write(html_text); tmp = f.name
    profile = tempfile.mkdtemp()
    try:
        if os.path.exists(pdf_path): os.unlink(pdf_path)
        r = subprocess.run([CHROME, '--headless=new', '--disable-gpu', f'--user-data-dir={profile}', '--no-first-run', '--no-default-browser-check',
                            '--no-pdf-header-footer', f'--print-to-pdf={pdf_path}', __import__('pathlib').Path(tmp).as_uri()], capture_output=True, encoding='utf-8', errors='replace', timeout=90)
        if not os.path.exists(pdf_path):
            raise RuntimeError(r.stderr[-800:])
    finally:
        os.unlink(tmp)
        shutil.rmtree(profile, ignore_errors=True)
    return pdf_path

if __name__ == '__main__':
    src = sys.argv[1]
    pdf = os.path.splitext(src)[0] + '.pdf'
    text = open(src, encoding='utf-8').read()
    if src.endswith('.md'):
        title = (re.search(r'^#\s+(.*)', text, re.M) or [None, os.path.basename(src)])[1]
        text = md_to_html(text, title)
    print_pdf(text, pdf)
    print(f'wrote {os.path.relpath(pdf, ROOT)}')
