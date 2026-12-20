// Tests for supabase/functions/fetch-link (the page reader) and lib/linkLookup.ts
// (how the form sorts what it read). Run:
//   FETCH_LINK_TEST=1 deno test --allow-env --allow-net --sloppy-imports tests/
import {checkUrl, decode, fileTitle, handler, isPrivateIp, looksBlocked, parseLink} from '../supabase/functions/fetch-link/index.ts';
import {classify, normUrl, shortDescription, sortFromText} from '../lib/linkLookup.ts';

const eq = (a: unknown, b: unknown, msg: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); };
const refused = async (url: string) => { try { await checkUrl(url); } catch { return; } throw new Error(`should refuse ${url}`); };

/* ---------------------------------------------------------------- reading pages */

// The head of a real Chief Delphi thread, trimmed.
const CD = `<title>FRC 4481 Team Rembrandts – Pit Flightcase - General Forum - Chief Delphi</title>
<meta property="og:site_name" content="Chief Delphi" />
<meta property="og:title" content="FRC 4481 Team Rembrandts – Pit Flightcase" />
<meta property="og:description" content="Presenting the 2023 Team Rembrandts Pit Flightcase &amp; Robot Cart  As international team, this flight case isn’t just a mobile workshop." />
<meta property="og:article:section" content="FIRST" />
<meta property="og:article:section" content="General Forum" />
<meta property="og:article:tag" content="pit" />
<meta property="og:article:tag" content="pits" />
<meta name="twitter:data1" value="4 mins 🕑" />
<meta property="article:published_time" content="2023-02-16T13:34:11+00:00" />`;

Deno.test('reads a Chief Delphi thread', () => {
  const r = parseLink(CD, 'https://www.chiefdelphi.com/t/frc-4481-team-rembrandts-pit-flightcase/427029');
  eq(r.title, 'FRC 4481 Team Rembrandts – Pit Flightcase', 'title');
  eq(r.description.startsWith('Presenting the 2023 Team Rembrandts Pit Flightcase & Robot Cart As'), true, 'description');
  eq([r.site, r.tags, r.sections, r.published], ['Chief Delphi', ['pit', 'pits'], ['FIRST', 'General Forum'], '2023-02-16'], 'details');
});

Deno.test('tidies "Thread - Category - Site" titles when there is no og:title', () => {
  const r = parseLink(CD.replace(/<meta property="og:title"[^>]*>/, ''), 'https://www.chiefdelphi.com/t/x/1');
  eq(r.title, 'FRC 4481 Team Rembrandts – Pit Flightcase', 'tidy');
  eq(parseLink('<title>Our 2025 Robot | Team 1234</title>', 'https://team1234.org/robot').title, 'Our 2025 Robot | Team 1234', 'keeps tails that are not the site');
  eq(parseLink('<title>Strategy Cookbook - Google Docs</title><meta property="og:site_name" content="Google Docs">', 'https://docs.google.com/document/d/1').title, 'Strategy Cookbook', 'google docs');
});

Deno.test('reads keywords as tags and decodes entities', () => {
  const r = parseLink('<meta name="keywords" content="swerve, drivetrain ,  pid"><meta property="og:title" content="Swerve &amp; More">', 'https://a.example.com/');
  eq([r.title, r.tags], ['Swerve & More', ['swerve', 'drivetrain', 'pid']], 'keywords');
  eq(decode('Tom &amp; Jerry&#x27;s &quot;Cat&quot; &#8482;'), `Tom & Jerry's "Cat" ™`, 'entities');
});

Deno.test('names a PDF from its file name', () => {
  eq(fileTitle(new URL('https://team.example.org/files/2025-Technical_Binder%20v2.pdf'), ''), '2025 Technical Binder v2', 'path');
  eq(fileTitle(new URL('https://x.example.com/download?id=1'), 'attachment; filename="Team 254 Tech Binder.pdf"'), 'Team 254 Tech Binder', 'header');
});

Deno.test('recognises blocked and empty pages', () => {
  eq(looksBlocked(parseLink('<title>Just a moment...</title>', 'https://a.example.com/')), true, 'cloudflare');
  eq(looksBlocked(parseLink('<title>Sign in - Google Accounts</title>', 'https://accounts.google.com/')), true, 'sign in');
  eq(looksBlocked(parseLink('<title>Onshape</title><meta property="og:site_name" content="Onshape">', 'https://cad.onshape.com/documents/1')), true, 'title is just the site');
  eq(looksBlocked(parseLink('<title>How to log in to the Driver Station</title>', 'https://docs.example.com/')), false, 'real page about logging in');
  eq(looksBlocked(parseLink(CD, 'https://www.chiefdelphi.com/t/x/1')), false, 'real page');
});

/* ---------------------------------------------------------------- safety */

Deno.test('spots private network addresses', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1'])
    if (!isPrivateIp(ip)) throw new Error(`${ip} should be private`);
  for (const ip of ['8.8.8.8', '172.32.0.1', '151.101.1.69', '2606:4700::1111'])
    if (isPrivateIp(ip)) throw new Error(`${ip} should be public`);
});

Deno.test('refuses links that could reach private systems', async () => {
  for (const u of ['http://example.com/', 'https://127.0.0.1/', 'https://169.254.169.254/latest/meta-data/', 'https://[::1]/', 'https://localhost/',
    'https://printer.local/', 'https://db.internal/', 'https://intranet/', 'https://example.com:8443/', 'https://user:pw@example.com/',
    'file:///etc/passwd', 'javascript:alert(1)', 'https://0x7f000001/', 'not a url'])
    await refused(u);
});

Deno.test('only people who can publish to PulsePit can use it', async () => {
  const realFetch = globalThis.fetch;
  const post = (h: Record<string, string>, url = 'https://example.com/') =>
    handler(new Request('https://f.test/', {method: 'POST', headers: {origin: 'https://bigbossg13.github.io', ...h}, body: JSON.stringify({url})}));
  try {
    let push = false, asked = '';
    globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
      asked = String(input) + ' ' + new Headers(init?.headers).get('authorization');
      return Promise.resolve(new Response(JSON.stringify({permissions: {push}}), {status: 200}));
    }) as typeof fetch;
    eq((await post({})).status, 401, 'no token');
    eq((await post({'x-github-token': 'not a token!'})).status, 401, 'junk token never reaches GitHub');
    eq((await post({'x-github-token': 'ghp_readonlyreadonlyreadonly'})).status, 401, 'token without push');
    eq(asked, 'https://api.github.com/repos/bigbossg13/PulsePit Bearer ghp_readonlyreadonlyreadonly', 'asks GitHub about this repo');
    push = true;
    const r = await post({'x-github-token': 'ghp_publisherpublisherpublisher'}, 'http://example.com/');
    eq([r.status, (await r.json()).error], [422, 'Only https:// links can be read.'], 'publisher gets past the check, and the link checks still apply');
  } finally {
    globalThis.fetch = realFetch;
  }
  const pre = await handler(new Request('https://f.test/', {method: 'OPTIONS', headers: {origin: 'https://evil.example'}}));
  eq([pre.status, pre.headers.get('access-control-allow-origin')], [204, 'https://bigbossg13.github.io'], 'other websites are not allowed to call it');
});

/* ---------------------------------------------------------------- sorting into categories */

Deno.test('works out the type from the address', () => {
  eq(normUrl('chiefdelphi.com/t/x/1'), 'https://chiefdelphi.com/t/x/1', 'adds https');
  eq(normUrl('not a link'), '', 'junk');
  eq(classify('https://youtu.be/ym2OzwbeB_Y').type, 'video', 'youtu.be');
  eq(classify('https://www.youtube.com/shorts/abc123').type, 'video', 'shorts');
  eq(classify('https://www.chiefdelphi.com/t/x/1').type, 'chief-delphi', 'chief delphi');
  const gh = classify('https://github.com/Team254/FRC-2024-Public');
  eq([gh.type, gh.subcategory, gh.minicategory], ['link', 'releases', 'Code Repo'], 'github');
  const cad = classify('https://cad.onshape.com/documents/abc');
  eq([cad.subcategory, cad.minicategory], ['releases', 'CAD'], 'onshape');
  eq(classify('https://github.com/Team254').subcategory, undefined, 'a GitHub user page is not a repo');
});

Deno.test('sorts Open Alliance threads', () => {
  const r = sortFromText({url: '', site: 'Chief Delphi', type: 'chief-delphi', title: 'FTC 23513 I.N.T. Robotics | Open Alliance Build Thread 2025-2026 Season', tags: ['openalliance', 'ftc', '2026', 'decode', 'ftc23513']});
  eq([r.subcategory, r.minicategory, r.competition, r.tags], ['open-alliance', 'Build Thread', 'ftc', ['decode']], 'ftc build thread');
  const k = sortFromText({url: '', site: 'Chief Delphi', type: 'chief-delphi', title: 'FRC 1678 2026 Kickoff Analysis', tags: ['open-alliance']});
  eq([k.subcategory, k.minicategory, k.competition], ['open-alliance', 'Kickoff Analysis', 'frc'], 'kickoff');
  const c = sortFromText({url: '', site: 'Chief Delphi', type: 'chief-delphi', title: 'Team 9999 2026 season recap', sections: ['FIRST', 'FTC Open Alliance']});
  eq([c.subcategory, c.minicategory, c.competition], ['open-alliance', 'Season Recap', 'ftc'], 'forum category only');
});

Deno.test('sorts binders and leaves other pages alone', () => {
  const b = sortFromText({url: '', site: 'x', type: 'link', title: 'Team 3847 2025 Technical Binder'});
  eq([b.subcategory, b.minicategory], ['releases', 'Technical Binder'], 'binder');
  const p = sortFromText({url: '', site: 'x', type: 'link', title: 'Our Engineering Portfolio', description: 'FIRST Tech Challenge team 123'});
  eq([p.subcategory, p.minicategory, p.competition], ['releases', 'Technical Binder', 'ftc'], 'ftc portfolio');
  const n = sortFromText({url: '', site: 'Chief Delphi', type: 'chief-delphi', title: 'FRC 4481 Team Rembrandts – Pit Flightcase', tags: ['pit', 'pits']});
  eq([n.subcategory, n.competition, n.tags], [undefined, 'frc', ['pit', 'pits']], 'ordinary thread');
  eq(sortFromText({url: '', site: 'x', type: 'link', title: 'FRC and FTC scouting'}).competition, undefined, 'both named: leave it');
  eq(sortFromText({url: '', site: 'YouTube', type: 'video', title: 'Pit Flightcase', description: 'Video from Team Rembrandts | FRC4481.'}).competition, 'frc', 'team number joined on');
});

Deno.test('shortens descriptions for cards', () => {
  eq(shortDescription('Short one.'), 'Short one.', 'short');
  const long = 'Presenting the 2023 Team Rembrandts Pit Flightcase and Robot Cart. As an international team, this flight case is more than a workshop. ' + 'It also carries everything we bring to events, from tools to spare parts and the robot itself, around the world.';
  eq(shortDescription(long), 'Presenting the 2023 Team Rembrandts Pit Flightcase and Robot Cart. As an international team, this flight case is more than a workshop.', 'sentence end');
  const words = 'word '.repeat(60);
  eq(shortDescription(words).endsWith('word…'), true, 'word end');
});
