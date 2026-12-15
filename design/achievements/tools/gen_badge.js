// Writes the Badge component for the Aretē Social Mockups canvas (project/Badge.dc.html) from the badge sheet.
// Usage: node gen_badge.js <sheet> <out> ["Title|Title|..."]
// Only the listed badges are embedded, to keep the file small; the default list is what the social boards use.
// Class styles are inlined because an imported component's <helmet> may only carry fonts.
const fs = require('fs');
const load = require('./load.js');
const { badges, html } = load(process.argv[2]);
const want = process.argv[4]
  ? process.argv[4].split('|')
  : ['1,000 lb Club','First 5K','Half Year','Hoplite','Selene','Atlas','25 PRs','Pheidippides','Hippeus','Lycabettus','Not found yet'];
if (!want.includes('Not found yet')) want.push('Not found yet');
const keys = ['shape','extra','icon','iconT','stampY','band','bandW','bandDash','veins','crown','art','detail','glyph','lbl','hid','short'];
const data = {};
for (const t of want) {
  const b = badges.find((x) => x.title === t);
  if (!b) throw new Error('missing ' + t);
  const o = { metal: b.fillUrl.match(/m-(\w+)/)[1] };
  for (const k of keys) o[k] = b[k] == null ? '' : b[k];
  data[t] = o;
}
const defs = html.match(/<defs>[\s\S]*?<\/defs>/)[0];
let tpl = html.match(/<svg viewBox="-8 -8 80 80" width="72" height="72" role="img" aria-label="\{\{b\.title\}\}">[\s\S]*?<\/svg>/)[0];
const cls = {
  bs: 'stroke-width: 3; stroke-linejoin: round;',
  bx: 'fill: none; stroke-width: 2.4; stroke-linecap: round;',
  bi: 'fill: none; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round;',
  bt: 'font: 800 9px Inter, sans-serif; text-anchor: middle;',
  bg: 'font: 800 15px Inter, sans-serif; text-anchor: middle;',
  bl: 'font: 800 5.4px Inter, sans-serif; text-anchor: middle; letter-spacing: 0.8px;',
  bh: 'font: 800 9px Inter, sans-serif; text-anchor: middle;',
};
tpl = tpl.replace(/ class="(\w+)"([^>]*?)( style="([^"]*)")?(\s*\/?>)/g, (m, c, mid, st, sv, end) => {
  if (!cls[c]) throw new Error('class ' + c);
  return mid + ' style="' + cls[c] + (sv ? ' ' + sv : '') + '"' + end;
});
if (/class=/.test(tpl)) throw new Error('class left');
tpl = tpl.replace('width="72" height="72" role="img" aria-label="{{b.title}}"', 'width="{{size}}" height="{{size}}" role="img" aria-label="{{label}}" style="display: block;"');
const out = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Badge component</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@800&amp;display=swap" rel="stylesheet">
<style>
body{margin:0}
</style>
</helmet>
<span style="position: relative; display: inline-flex; flex-shrink: 0; width: {{size}}px; height: {{size}}px; font-family: Inter, sans-serif;">
<svg width="0" height="0" aria-hidden="true" style="position: absolute;">${defs}</svg>
${tpl}
</span>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"badge":{"editor":"enum","options":${JSON.stringify(want)},"default":"1,000 lb Club"},"size":{"editor":"number","default":120},"locked":{"editor":"boolean","default":false},"$preview":{"width":120,"height":120}}'>
// Badge art from design/achievements/canvas/Badges.dc.html (generated: the sheet's own shapes, bands, icons and metals)
var BADGES = ${JSON.stringify(data)};
class Component extends DCLogic {
renderVals() {
var name = this.props.badge ?? '1,000 lb Club';
var d = BADGES[name] || BADGES['Not found yet'];
var locked = (this.props.locked ?? false) || d.metal === 'locked';
var m = locked ? 'locked' : d.metal;
var b = Object.assign({}, d, { fillUrl: 'url(#m-' + m + ')', rimUrl: 'url(#r-' + m + ')', inkUrl: 'url(#i-' + m + ')', iconUrl: 'url(#j-' + m + ')' });
var label = name === 'Not found yet' ? 'Hidden badge, not found yet' : name + (locked ? ', locked' : ', ' + m);
return { b: b, size: Number(this.props.size ?? 120), label: label };
}
}
</script>
</body>
</html>
`;
fs.writeFileSync(process.argv[3], out);
console.log('ok', out.length);
