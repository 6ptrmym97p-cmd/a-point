"""Leest tabellen en opsommingen uit Wikipedia-HTML (parse-API) zonder externe pakketten."""
from html.parser import HTMLParser
import re

class Cell:
    def __init__(self, header):
        self.header = header; self.text = ''; self.links = []; self.colspan = 1; self.rowspan = 1

class P(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tables = []; self.lists = []; self.stack = []  # table stack
        self.cell = None; self.li = None; self.li_depth = 0; self.skip = 0; self.heading = None; self.section = ''
        self.in_a = None
    def handle_starttag(self, tag, a):
        a = dict(a)
        cls = a.get('class', '') or ''
        if tag in ('sup', 'style', 'script') or 'mw-editsection' in cls or 'reference' in cls or 'navbox' in cls:
            self.skip += 1 if tag in ('sup','style','script','span','div','table','ol','ul') else 0
            self._skiptag = tag
            return
        if self.skip: 
            if tag in ('sup','style','script','span','div','table','ol','ul'): self.skip += 1
            return
        if tag in ('h2','h3','h4'): self.heading = ''
        if tag == 'table':
            self.stack.append({'rows': [], 'section': self.section, 'cls': cls})
        elif tag == 'tr' and self.stack:
            self.stack[-1]['rows'].append([])
        elif tag in ('td','th') and self.stack and self.stack[-1]['rows']:
            self.cell = Cell(tag == 'th'); self.cell.colspan = int(re.sub(r'\D','',a.get('colspan','1')) or 1); self.cell.rowspan = int(re.sub(r'\D','',a.get('rowspan','1')) or 1)
            self.stack[-1]['rows'][-1].append(self.cell)
        elif tag == 'li' and not self.stack:
            self.li_depth += 1
            if self.li_depth == 1:
                self.li = {'text': '', 'links': [], 'section': self.section}
        elif tag == 'a':
            href = a.get('href', '')
            if href.startswith('/wiki/') and ':' not in href[6:]:
                title = urllib_unquote(href[6:].split('#')[0]).replace('_', ' ')
                self.in_a = {'title': title, 'text': '', 'red': 'new' in cls}
            elif 'redlink=1' in href:
                m = re.search(r'title=([^&]+)', href)
                self.in_a = {'title': urllib_unquote(m.group(1)).replace('_',' ') if m else '', 'text': '', 'red': True}
    def handle_endtag(self, tag):
        if self.skip:
            if tag in ('sup','style','script','span','div','table','ol','ul'): self.skip -= 1
            return
        if tag in ('h2','h3','h4') and self.heading is not None:
            self.section = self.heading.strip(); self.heading = None
        if tag == 'a' and self.in_a:
            tgt = self.cell if self.cell else self.li
            if tgt is not None: tgt.links.append(self.in_a) if isinstance(tgt, Cell) else tgt['links'].append(self.in_a)
            self.in_a = None
        if tag in ('td','th'): self.cell = None
        elif tag == 'table' and self.stack:
            self.tables.append(self.stack.pop())
        elif tag == 'li' and not self.stack:
            if self.li_depth == 1 and self.li: self.lists.append(self.li); self.li = None
            self.li_depth = max(0, self.li_depth - 1)
    def handle_data(self, d):
        if self.skip: return
        if self.heading is not None: self.heading += d
        if self.in_a is not None: self.in_a['text'] += d
        if self.cell is not None: self.cell.text += d
        elif self.li is not None: self.li['text'] += d

from urllib.parse import unquote as urllib_unquote

def grid(table):
    """Tabel als lijst rijen met rowspan/colspan uitgevouwen."""
    out = []; pending = {}
    for row in table['rows']:
        r = []; col = 0; cells = list(row)
        while cells or col in pending:
            if col in pending:
                c, left = pending[col]; r.append(c)
                if left > 1: pending[col] = (c, left - 1)
                else: del pending[col]
                col += 1; continue
            c = cells.pop(0)
            for _ in range(c.colspan):
                r.append(c)
                if c.rowspan > 1: pending[col] = (c, c.rowspan - 1)
                col += 1
        out.append(r)
    return out

def parse(html):
    p = P(); p.feed(html); return p
